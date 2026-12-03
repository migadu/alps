// Package cluster provides gossip-based cluster membership and leader election
// using HashiCorp's memberlist library. The leader is determined deterministically
// by lexicographic ordering of node names — the node with the smallest name is leader.
//
// This is used primarily for TLS certificate management: only the leader node
// is allowed to request new certificates from Let's Encrypt, preventing race
// conditions and rate limit exhaustion across multiple instances.
package cluster

import (
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	sockaddr "github.com/hashicorp/go-sockaddr"
	"github.com/hashicorp/memberlist"
	"github.com/migadu/alps/internal/safego"
)

// Cluster manages memberlist-based cluster membership and leader election.
type Cluster struct {
	ml     *memberlist.Memberlist
	logger *slog.Logger

	// Leader election
	leader    string
	leaderMtx sync.RWMutex

	// Messaging
	broadcasts *memberlist.TransmitLimitedQueue
	msgHandler func(msg []byte)
	msgMtx     sync.RWMutex

	// The port memberlist gives a peer written without one: its own bind port.
	peerPort int

	// Lifecycle
	done         chan struct{}
	shutdownOnce sync.Once
}

// Config holds configuration for creating a cluster.
type Config struct {
	NodeName      string   // This node's name (defaults to hostname, determines leader order)
	BindAddr      string   // Address to bind to (e.g., "0.0.0.0")
	BindPort      int      // Port to bind to for memberlist (0 chooses an unused port; the CLI defaults to7946)
	Peers         []string // Other cluster nodes to connect to (e.g., ["node1:7946", "node2:7946"])
	SecretKey     []byte   // 32-byte encryption key for gossip protocol (AES-256)
	AllowInsecure bool     // Permit running without a SecretKey (unencrypted, unauthenticated gossip)
	Logger        *slog.Logger
}

// NewCluster creates a new cluster instance with memberlist and leader election.
func NewCluster(cfg Config) (*Cluster, error) {
	if cfg.BindAddr != "" && net.ParseIP(cfg.BindAddr) == nil {
		return nil, fmt.Errorf("cluster bind address %q must be an IP address", cfg.BindAddr)
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}

	cluster := &Cluster{
		logger: cfg.Logger,
		done:   make(chan struct{}),
	}

	// Create memberlist configuration
	mlConfig := memberlist.DefaultLANConfig()

	if cfg.NodeName != "" {
		mlConfig.Name = cfg.NodeName
	}
	if cfg.BindAddr != "" {
		mlConfig.BindAddr = cfg.BindAddr
	}
	if cfg.BindPort >= 0 {
		mlConfig.BindPort = cfg.BindPort
	}

	// Advertise a concrete address to peers. Binding to 0.0.0.0 or :: (or
	// empty) means "all interfaces"; advertising that literally makes peers try
	// to reach us at an unspecified address and mark us suspect/dead, so
	// membership never forms. memberlist picks the host's private address
	// itself, but only for the literal "0.0.0.0" (an empty bind is that too).
	// For "::" it would advertise "::", so pick an address here, in a family
	// the "::" listeners serve: they accept IPv4 too where the system has
	// IPv4-mapped IPv6 sockets, and IPv6 only where it has not (OpenBSD,
	// DragonFly). Non-IP bind addresses are rejected before creating any
	// listener.
	if ip := net.ParseIP(cfg.BindAddr); ip != nil {
		switch {
		case !ip.IsUnspecified():
			mlConfig.AdvertiseAddr = cfg.BindAddr
		case ip.To4() == nil:
			private, err := sockaddr.GetPrivateInterfaces()
			if err != nil {
				return nil, fmt.Errorf("cluster bind address %q: cannot find a private address to advertise: %w", cfg.BindAddr, err)
			}
			addr, err := ipv6WildcardAdvertiseAddr(ipv6WildcardServesIPv4(), private)
			if err != nil {
				return nil, fmt.Errorf("cluster bind address %q: %w", cfg.BindAddr, err)
			}
			mlConfig.AdvertiseAddr = addr
		}
	}
	if cfg.BindPort >= 0 {
		mlConfig.AdvertisePort = cfg.BindPort
	}

	// Enable gossip encryption if secret key is provided. Both cluster consumers
	// (rate-limit events, leader election for cert issuance) are security
	// sensitive, so refuse to run unencrypted/unauthenticated unless the operator
	// explicitly opted in.
	if len(cfg.SecretKey) > 0 {
		if len(cfg.SecretKey) != 32 {
			return nil, fmt.Errorf("secret key must be exactly 32 bytes, got %d", len(cfg.SecretKey))
		}
		mlConfig.SecretKey = cfg.SecretKey
		mlConfig.GossipVerifyIncoming = true
		mlConfig.GossipVerifyOutgoing = true
		cfg.Logger.Info("gossip encryption enabled (AES-256)")
	} else if !cfg.AllowInsecure {
		return nil, fmt.Errorf("cluster secret_key is required: without it gossip is unencrypted and unauthenticated, allowing forged rate-limit events (arbitrary account lockout / lockout clearing) and leader hijacking; set cluster.secret_key, or set cluster.allow_insecure = true to run without encryption on a fully trusted network")
	} else {
		cfg.Logger.Warn("gossip encryption DISABLED (allow_insecure set) - cluster communication is INSECURE")
	}

	// Set event delegate for membership changes (triggers leader recalculation)
	mlConfig.Events = cluster

	// Minimal delegate (no custom gossip messages needed for ALPS)
	mlConfig.Delegate = cluster

	// Disable memberlist's built-in logging (route to slog)
	mlConfig.LogOutput = &logWriter{logger: cfg.Logger}

	// Create memberlist
	ml, err := memberlist.Create(mlConfig)
	if err != nil {
		return nil, fmt.Errorf("failed to create memberlist: %w", err)
	}

	cluster.leaderMtx.Lock()
	cluster.ml = ml
	cluster.broadcasts = &memberlist.TransmitLimitedQueue{
		NumNodes:       func() int { return ml.NumMembers() },
		RetransmitMult: 3,
	}
	cluster.leaderMtx.Unlock()

	// Create has replaced a BindPort of 0 with the port it bound.
	cluster.peerPort = mlConfig.BindPort

	// Join peers if provided. This is best-effort at startup (peers may not be up
	// yet); rejoinLoop below periodically retries so a failed initial join or a
	// healed network partition does not leave independent groups
	// (each of which would elect a leader and independently request LE certs).
	if len(cfg.Peers) > 0 {
		if _, err := ml.Join(cfg.Peers); err != nil {
			cfg.Logger.Warn("failed to join some peers (may be first node)", "error", err)
		}
		go cluster.rejoinLoop(cfg.Peers)
	}

	// Initialize leader election
	cluster.updateLeader()

	// Start periodic leader check (handles missed events, failure detection)
	go func() {
		// Each check recovers on its own; this is for the loop itself.
		defer cluster.recoverPanic("the cluster leader loop")
		ticker := time.NewTicker(1 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-cluster.done:
				return
			case <-ticker.C:
				cluster.updateLeaderSafely()
			}
		}
	}()

	cfg.Logger.Info("cluster started",
		"node_name", ml.LocalNode().Name,
		"bind_addr", mlConfig.BindAddr,
		"bind_port", mlConfig.BindPort,
		"advertise_addr", mlConfig.AdvertiseAddr,
		"advertise_port", mlConfig.AdvertisePort,
		"members", ml.NumMembers(),
		"leader", cluster.GetLeader(),
		"is_leader", cluster.IsLeader())

	return cluster, nil
}

// updateLeaderSafely recalculates leadership with its own recover.
//
// As tryRejoin below: the recover was on the goroutine, outside the for, so one
// panic reading memberlist state ended leader election permanently. A node that
// was leader would then stay leader in its own view forever, and a node that
// should have been promoted never would — so certificate issuance either never
// hands over, or is done by two nodes at once. This loop exists precisely to
// catch the membership changes the event delegate missed; it has to outlive a
// bad tick.
func (c *Cluster) updateLeaderSafely() {
	c.runSafely(c.updateLeader)
}

// runSafely runs fn, turning a panic into a logged error. The ticker loop and
// the memberlist event delegate both update leadership through this: a panic
// reading memberlist state must not end the ticker loop, and on the event
// delegate's spawned goroutines it would otherwise kill the whole process.
func (c *Cluster) runSafely(fn func()) {
	defer func() {
		if r := recover(); r != nil {
			c.logger.Error("panic in cluster leader check - continuing", "panic", r)
		}
	}()
	fn()
}

// recoverPanic, deferred, recovers from a panic and logs it with the stack
// where it began. It must be the deferred call itself: recover stops a panic
// only there.
func (c *Cluster) recoverPanic(what string) {
	if v := recover(); v != nil {
		safego.Log(c.logger)(safego.Recovered(what, v))
	}
}

// rejoinLoop periodically contacts configured discovery seeds and missing IP peers.
// Multiple live members can still be only one side of a partition. memberlist never merges
// two disjoint clusters on its own — someone must call Join again — so without
// this a failed startup join or a partition heals into permanent split-brain,
// with every partition electing its own leader.
func (c *Cluster) rejoinLoop(peers []string) {
	// Each attempt recovers on its own (see tryRejoin); this is for the loop
	// itself.
	defer c.recoverPanic("the cluster rejoin loop")
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-c.done:
			return
		case <-ticker.C:
			c.tryRejoin(peers)
		}
	}
}

// tryRejoin contacts configured host names and IP peers absent from membership,
// including peers in another partition that still has multiple live nodes.
// Recover each attempt separately so one failure cannot stop future retries.
func (c *Cluster) tryRejoin(peers []string) {
	defer func() {
		if r := recover(); r != nil {
			c.logger.Error("panic in cluster rejoin attempt - continuing", "panic", r)
		}
	}()
	if c.ml == nil {
		return
	}
	missing := c.missingPeers(peers)
	if len(missing) == 0 {
		return
	}
	before := c.ml.NumMembers()
	if _, err := c.ml.Join(missing); err != nil {
		c.logger.Debug("cluster rejoin attempt failed", "error", err)
		return
	}
	// Join merges the peer's view before it returns. A join that found no one
	// new is routine, for instance a peer whose advertised address differs
	// from every address its name resolves to; only growth is news.
	if after := c.ml.NumMembers(); after > before {
		c.logger.Info("cluster rejoined peers", "members", after)
	} else {
		c.logger.Debug("cluster rejoin found no new members", "peers", missing, "members", after)
	}
}

// missingPeers skips only literal IP addresses already in membership.
// Host names remain discovery seeds: memberlist's TCP-first DNS lookup may
// find nodes that a separate Go lookup would miss, even when some addresses
// behind the name are already members. Leave resolution and errors to Join.
func (c *Cluster) missingPeers(peers []string) []string {
	known := make(map[string]bool)
	for _, member := range c.ml.Members() {
		known[member.Address()] = true
	}
	seen := make(map[string]bool)
	var missing []string
	for _, peer := range peers {
		if peer == "" || seen[peer] {
			continue
		}
		seen[peer] = true
		addr, literal := c.literalPeerAddress(peer)
		if !literal || !known[addr] {
			missing = append(missing, peer)
		}
	}
	return missing
}

// literalPeerAddress normalizes a literal IP peer to memberlist's "IP:port"
// form. An optional "name/" prefix is dropped, and a peer without a port gets
// this node's bind port. Host names and malformed peers are left for Join.
func (c *Cluster) literalPeerAddress(peer string) (string, bool) {
	if i := strings.Index(peer, "/"); i > 0 {
		peer = peer[i+1:]
	}
	if !hasPort(peer) {
		peer = net.JoinHostPort(strings.Trim(peer, "[]"), strconv.Itoa(c.peerPort))
	}
	host, sport, err := net.SplitHostPort(peer)
	if err != nil {
		return "", false
	}
	port, err := strconv.ParseUint(sport, 10, 16)
	if err != nil {
		return "", false
	}
	if ip := net.ParseIP(host); ip != nil {
		return net.JoinHostPort(ip.String(), strconv.FormatUint(port, 10)), true
	}
	return "", false
}

// hasPort is memberlist's test for a port: after a bracketed IPv6 address, a
// colon past the bracket; otherwise exactly one colon, since an IPv6 address
// written without brackets cannot carry one.
func hasPort(s string) bool {
	if strings.LastIndex(s, "[") == 0 {
		return strings.LastIndex(s, ":") > strings.LastIndex(s, "]")
	}
	return strings.Count(s, ":") == 1
}

// IsLeader returns true if this node is the cluster leader.
// Leader is determined by lexicographic ordering of node names (deterministic).
func (c *Cluster) IsLeader() bool {
	c.leaderMtx.RLock()
	defer c.leaderMtx.RUnlock()
	if c.ml == nil {
		return false
	}
	return c.leader == c.ml.LocalNode().Name
}

// GetLeader returns the current leader node name.
func (c *Cluster) GetLeader() string {
	c.leaderMtx.RLock()
	defer c.leaderMtx.RUnlock()
	return c.leader
}

// NumMembers returns the number of cluster members.
func (c *Cluster) NumMembers() int {
	return c.ml.NumMembers()
}

// LocalNodeName returns this node's name.
func (c *Cluster) LocalNodeName() string {
	return c.ml.LocalNode().Name
}

// updateLeader determines cluster leader based on member list.
// Leader = node with lexicographically smallest node name (deterministic).
func (c *Cluster) updateLeader() {
	c.leaderMtx.Lock()
	defer c.leaderMtx.Unlock()

	if c.ml == nil {
		return
	}

	members := c.ml.Members()
	if len(members) == 0 {
		return
	}

	sort.Slice(members, func(i, j int) bool {
		return members[i].Name < members[j].Name
	})

	newLeader := members[0].Name
	if c.leader != newLeader {
		oldLeader := c.leader
		c.leader = newLeader
		c.logger.Info("cluster leader changed",
			"old_leader", oldLeader,
			"new_leader", c.leader,
			"is_leader", c.leader == c.ml.LocalNode().Name)
	}
}

// Shutdown gracefully shuts down the cluster.
// Idempotent — safe to call multiple times.
func (c *Cluster) Shutdown() error {
	var err error
	c.shutdownOnce.Do(func() {
		close(c.done)

		if c.ml != nil {
			if leaveErr := c.ml.Leave(5 * time.Second); leaveErr != nil {
				c.logger.Warn("failed to gracefully leave cluster", "error", leaveErr)
			}
			err = c.ml.Shutdown()
		}
	})
	return err
}

// HealthStatus returns cluster health information.
func (c *Cluster) HealthStatus() map[string]interface{} {
	members := c.ml.Members()
	alive, suspect, dead := 0, 0, 0

	for _, member := range members {
		switch member.State {
		case memberlist.StateAlive:
			alive++
		case memberlist.StateSuspect:
			suspect++
		case memberlist.StateDead:
			dead++
		}
	}

	return map[string]interface{}{
		"node_name":       c.LocalNodeName(),
		"total_members":   len(members),
		"alive_members":   alive,
		"suspect_members": suspect,
		"dead_members":    dead,
		"leader":          c.GetLeader(),
		"is_leader":       c.IsLeader(),
	}
}

// Broadcast sends a message to every other member of the cluster.
//
// One copy goes straight to each of them, and the message is queued for gossip
// as well. Gossip alone sends a broadcast RetransmitMult*ceil(log10(N+1))
// times, to peers picked at random, and a peer does not pass a user message
// on: from five nodes up that is fewer sends than there are peers, so every
// broadcast missed one. The gossiped copies stay, to make up for a datagram
// that is lost. A member therefore receives a message more than once, and
// must act on it once: a rate-limit event carries an ID for that, and a
// second-factor hint only sets a flag.
func (c *Cluster) Broadcast(msg []byte) {
	if c.ml != nil {
		local := c.ml.LocalNode().Name
		for _, node := range c.ml.Members() {
			if node.Name == local {
				continue
			}
			if err := c.ml.SendBestEffort(node, msg); err != nil {
				c.logger.Debug("cluster message not sent", "node", node.Name, "error", err)
			}
		}
	}
	if c.broadcasts != nil {
		c.broadcasts.QueueBroadcast(&broadcastMsg{msg: msg})
	}
}

// SetMessageHandler registers a callback for incoming gossip messages.
func (c *Cluster) SetMessageHandler(handler func(msg []byte)) {
	c.msgMtx.Lock()
	defer c.msgMtx.Unlock()
	c.msgHandler = handler
}

// --- Memberlist EventDelegate Implementation ---

func (c *Cluster) NotifyJoin(node *memberlist.Node) {
	c.logger.Info("node joined cluster", "node", node.Name, "addr", node.Address())
	go c.runSafely(c.updateLeader)
}

func (c *Cluster) NotifyLeave(node *memberlist.Node) {
	c.logger.Info("node left cluster", "node", node.Name, "addr", node.Address())
	go c.runSafely(c.updateLeader)
}

func (c *Cluster) NotifyUpdate(node *memberlist.Node) {
	c.logger.Debug("node updated", "node", node.Name, "addr", node.Address())
}

// --- Memberlist Delegate Implementation ---

func (c *Cluster) NodeMeta(limit int) []byte { return nil }

// NotifyMsg receives a user-data message from a peer.
//
// memberlist's Delegate contract is explicit about two things here, and this
// used to honour neither:
//
//   - "Care should be taken that this method does not block, since doing so
//     would block the entire UDP packet receive loop." The handler hands
//     rate-limit events to RateLimiter.HandleClusterMessage, which takes the
//     rate limiter's mutex — the same mutex every login check holds. Under
//     login load the gossip receive loop stalled behind it, and a stalled
//     receive loop is how a healthy node starts looking dead to its peers.
//   - "the byte slice may be modified after the call returns, so it should be
//     copied if needed." Handing the live buffer to a goroutine makes that a
//     real race rather than a theoretical one, so the copy comes first.
//
// The handler recovers from a panic, on its own goroutine. Every node is sent
// the same message, and one that ended the process would end every node at
// once.
func (c *Cluster) NotifyMsg(data []byte) {
	c.msgMtx.RLock()
	handler := c.msgHandler
	c.msgMtx.RUnlock()
	if handler == nil {
		return
	}

	buf := make([]byte, len(data))
	copy(buf, data)
	safego.Go("a cluster message's handler", safego.Log(c.logger), func() { handler(buf) })
}

func (c *Cluster) GetBroadcasts(overhead, limit int) [][]byte {
	if c.broadcasts != nil {
		return c.broadcasts.GetBroadcasts(overhead, limit)
	}
	return nil
}

func (c *Cluster) LocalState(join bool) []byte            { return nil }
func (c *Cluster) MergeRemoteState(buf []byte, join bool) {}

// --- Helpers ---

// DecodeSecretKey decodes a base64-encoded secret key string into bytes.
func DecodeSecretKey(encoded string) ([]byte, error) {
	decoded, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, fmt.Errorf("failed to decode secret key: %w", err)
	}
	if len(decoded) != 32 {
		return nil, fmt.Errorf("secret key must be 32 bytes when decoded, got %d", len(decoded))
	}
	return decoded, nil
}

type logWriter struct {
	logger *slog.Logger
}

func (w *logWriter) Write(p []byte) (n int, err error) {
	msg := string(p)
	if len(msg) > 0 && msg[len(msg)-1] == '\n' {
		msg = msg[:len(msg)-1]
	}
	w.logger.Debug(msg)
	return len(p), nil
}

// ipv6WildcardAdvertiseAddr picks the address a node bound to "::" advertises
// from the host's private addresses, in the order memberlist ranks them for a
// "0.0.0.0" bind. Where the "::" listeners serve IPv6 only, an IPv4 address
// would reach no listener, so only an IPv6 one is taken.
func ipv6WildcardAdvertiseAddr(servesIPv4 bool, private sockaddr.IfAddrs) (string, error) {
	for _, ifAddr := range private {
		ipAddr := sockaddr.ToIPAddr(ifAddr.SockAddr)
		if ipAddr == nil {
			continue
		}
		ip := *(*ipAddr).NetIP()
		if !servesIPv4 && ip.To4() != nil {
			continue
		}
		return ip.String(), nil
	}
	if !servesIPv4 {
		return "", errors.New("the host has no private IPv6 address to advertise, and on this system a listener on :: serves IPv6 only; set bind to this node's own address")
	}
	return "", errors.New("the host has no private address to advertise; set bind to this node's own address")
}

// ipv6WildcardServesIPv4 reports whether a listener on "::" also accepts IPv4
// connections. Go makes it dual-stack where the system has IPv4-mapped IPv6
// sockets, and IPv6 only where it has not. memberlist's TCP and UDP listeners
// for a "::" bind are made the same way, so a short-lived loopback listener
// answers for them.
func ipv6WildcardServesIPv4() bool {
	ln, err := net.Listen("tcp", "[::]:0")
	if err != nil {
		return false
	}
	defer ln.Close()
	port := strconv.Itoa(ln.Addr().(*net.TCPAddr).Port)
	conn, err := net.DialTimeout("tcp", net.JoinHostPort("127.0.0.1", port), time.Second)
	if err != nil {
		return false
	}
	conn.Close()
	return true
}
