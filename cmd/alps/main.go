package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"log/slog"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	_ "github.com/emersion/go-message/charset"
	"github.com/go-webauthn/webauthn/webauthn"
	"github.com/migadu/alps"
	"github.com/migadu/alps/cluster"
	"github.com/migadu/alps/internal/safego"
	"github.com/migadu/alps/tlsmanager"
	_ "golang.org/x/text/encoding/japanese"
	_ "golang.org/x/text/encoding/korean"
	_ "golang.org/x/text/encoding/simplifiedchinese"
	_ "golang.org/x/text/encoding/traditionalchinese"
	_ "golang.org/x/text/encoding/unicode"
)

var (
	version = "unknown"
	commit  = "unknown"
	date    = "unknown"
)

func main() { os.Exit(run()) }

// run returns only after startup and runtime resources have been released.
func run() int {
	// Registered first so that it runs last: SIGINT and SIGTERM stay ignored
	// until every deferred shutdown step below has run (see the wait at the
	// end of run).
	var stopShutdownSignals func()
	defer func() {
		if stopShutdownSignals != nil {
			stopShutdownSignals()
		}
	}()

	var (
		options      alps.Options
		configFile   string
		printVersion bool
	)
	flag.StringVar(&configFile, "config", "", "path to TOML configuration file")
	flag.BoolVar(&printVersion, "version", false, "print version information and exit")

	flag.Usage = func() {
		fmt.Fprintf(flag.CommandLine.Output(), "usage: alps -config <path-to-config.toml>\n")
		flag.PrintDefaults()
	}

	flag.Parse()

	if printVersion {
		fmt.Printf("alps %s (%s) built at %s\n", version, commit, date)
		return 0
	}

	if configFile == "" {
		fmt.Fprintf(os.Stderr, "Error: -config flag is required\n")
		flag.Usage()
		return 1
	}

	config, err := LoadConfig(configFile)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error loading config file: %v\n", err)
		return 1
	}

	options, err = config.ToOptions()
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error generating options: %v\n", err)
		return 1
	}
	// A binary built without the version linked in (go build, go run) shows
	// none rather than "unknown".
	if version != "unknown" {
		options.Version = version
	}

	// Apply config file values
	if config.Server.TempDir != "" {
		if err := os.Setenv("TMPDIR", config.Server.TempDir); err != nil {
			fmt.Fprintf(os.Stderr, "Warning: failed to set TMPDIR: %v\n", err)
		}
	}

	// Create logger based on config or defaults
	logger := config.ToLogger()
	// Bridge standard-library log calls and structured subsystem logs to the
	// configured destination, format and level.
	slog.SetDefault(logger.Slog())
	stopLogReopen := watchSIGHUP(logger)
	defer stopLogReopen()
	// Provider-specific TOML has now been decoded by ToOptions, so legitimate
	// provider keys are no longer counted as unknown. Log key names, not values.
	for _, key := range config.UnknownKeys() {
		logger.Warnf("Unknown configuration key: %s (ignored)", key.String())
	}

	// Initialize cluster for leader election and gossip broadcasting (if enabled)
	var clusterMgr *cluster.Cluster
	if config.Cluster.Enabled {
		// Decode secret key from base64
		var secretKey []byte
		secretKeyStr := os.Getenv("CLUSTER_SECRET_KEY")
		if secretKeyStr == "" {
			secretKeyStr = config.Cluster.SecretKey
		}
		if secretKeyStr != "" {
			secretKey, err = cluster.DecodeSecretKey(secretKeyStr)
			if err != nil {
				logger.Errorf("failed to decode cluster secret key: %v", err)
				return 1
			}
		}

		nodeID := config.Cluster.NodeID
		if nodeID == "" {
			if h, hErr := os.Hostname(); hErr == nil {
				nodeID = h
			}
		}

		clusterMgr, err = cluster.NewCluster(cluster.Config{
			NodeName:      nodeID,
			BindAddr:      config.Cluster.GetBindAddr(),
			BindPort:      config.Cluster.GetBindPort(),
			Peers:         config.Cluster.Peers,
			SecretKey:     secretKey,
			AllowInsecure: config.Cluster.AllowInsecure,
			Logger:        logger.Slog(),
		})
		if err != nil {
			// Fatal, not a silent single-node fallback: with clustering
			// configured, a node without a leadership signal would treat
			// itself as a standalone instance — including issuing Let's
			// Encrypt certificates ungated and writing to the shared cert
			// store. A fleet-wide config error (e.g. missing secret key)
			// would then turn EVERY node into an independent issuer.
			logger.Errorf("failed to initialize cluster (clustering is enabled in config, refusing to run ungated): %v", err)
			return 1
		}
		defer clusterMgr.Shutdown()
		options.ClusterBroadcaster = clusterMgr
	}

	s, err := alps.New(logger, &options)
	if err != nil {
		logger.Error(err)
		return 1
	}

	defer s.Close()

	if clusterMgr != nil {
		clusterMgr.SetMessageHandler(s.HandleClusterMessage)
	}

	// Initialize WebAuthn
	rpID := "localhost"
	rpDisplayName := "Alps Webmail"
	rpOrigins := []string{"http://localhost:1323", "http://localhost:5173"}

	if config.WebAuthn.RPID != "" {
		rpID = config.WebAuthn.RPID
	} else {
		// WebAuthn is bound to the browser-facing hostname and cannot be derived
		// from forwarded headers, so a proxied deployment that leaves this unset
		// silently falls back to localhost and fails in the browser at enrolment.
		logger.Warnf("WebAuthn: [webauthn] rpid is unset, defaulting to %q — 2FA will not work "+
			"unless served from localhost; set rpid and origins to your public hostname", rpID)
	}
	if config.WebAuthn.RPDisplayName != "" {
		rpDisplayName = config.WebAuthn.RPDisplayName
	}
	if len(config.WebAuthn.RPOrigins) > 0 {
		rpOrigins = config.WebAuthn.RPOrigins
	}

	warnWebAuthnOrigins(logger, rpID, rpOrigins)

	s.WebAuthn, err = webauthn.New(&webauthn.Config{
		RPDisplayName: rpDisplayName,
		RPID:          rpID,
		RPOrigins:     rpOrigins,
	})
	if err != nil {
		logger.Errorf("Failed to initialize WebAuthn: %v", err)
		return 1
	}

	// Initialize TLS manager if configured
	var tlsMgr *tlsmanager.Manager
	var acmeHTTPServer *http.Server
	if config.TLS.Enabled {
		tlsCfg, err := buildTLSConfig(config.TLS)
		if err != nil {
			logger.Errorf("Failed to build TLS config: %v", err)
			return 1
		}

		if err := validateClusterTLS(config.Cluster.Enabled, tlsCfg); err != nil {
			logger.Errorf("%v", err)
			return 1
		}

		// Create slog logger from alps logger for TLS manager
		slogLogger := logger.Slog()

		if clusterMgr != nil {
			// Cluster enabled: only leader can request new certs from Let's Encrypt
			tlsMgr, err = tlsmanager.NewManager(tlsCfg, slogLogger, clusterMgr.IsLeader)
		} else {
			// Single-instance mode
			tlsMgr, err = tlsmanager.NewManager(tlsCfg, slogLogger)
		}

		if err != nil {
			logger.Errorf("Failed to initialize TLS manager: %v", err)
			return 1
		}
		defer tlsMgr.Close()

		// Start HTTP-01 challenge handler on all nodes for distributed solving.
		// This allows any node to serve challenges from shared storage (S3),
		// not just the node that initiated the certificate request.
		if tlsCfg.Provider == tlsmanager.ProviderLetsEncrypt {
			acmeHTTPAddr := tlsCfg.LetsEncrypt.ACMEHTTPAddr
			if acmeHTTPAddr == "" {
				acmeHTTPAddr = ":80"
			}
			acmeHTTPServer = newACMEHTTPServer(acmeHTTPAddr, tlsMgr.HTTPHandler(), &options, logger)
			go func() {
				defer func() {
					if v := recover(); v != nil {
						safego.Log(logger.Slog())(safego.Recovered("the ACME HTTP-01 challenge handler", v))
					}
				}()
				logger.Infof("Starting ACME HTTP-01 challenge handler on %s", acmeHTTPAddr)
				if err := acmeHTTPServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
					logger.Errorf("ACME HTTP-01 handler error: %v", err)
				}
			}()
		}
	}

	// Apply timeout defaults
	readTimeout := options.ReadTimeout
	if readTimeout == 0 {
		readTimeout = 10 * time.Second
	}
	writeTimeout := options.WriteTimeout
	if writeTimeout == 0 {
		writeTimeout = 60 * time.Second
	}
	idleTimeout := options.IdleTimeout
	if idleTimeout == 0 {
		idleTimeout = 120 * time.Second
	}

	httpServer := &http.Server{
		Addr:         config.Server.Addr,
		Handler:      s,
		ReadTimeout:  readTimeout,
		WriteTimeout: writeTimeout,
		IdleTimeout:  idleTimeout,
		ErrorLog: log.New(&tlsErrorFilter{
			logger: logger,
			debug:  options.Debug,
		}, "", 0),
	}

	// Add TLS config if enabled
	if tlsMgr != nil && tlsMgr.IsEnabled() {
		httpServer.TLSConfig = tlsMgr.GetTLSConfig()
	}
	// An event stream lasts until the page goes, and the shutdown below
	// would wait out its deadline for them.
	httpServer.RegisterOnShutdown(safego.Func("ending the event streams", safego.Log(logger.Slog()), s.EndEventStreams))

	listenerErrors := make(chan error, 1)
	go func() {
		// A panic here is the listener's failure: the server shuts down as
		// for any other, rather than the process ending on the spot.
		defer func() {
			if v := recover(); v != nil {
				p := safego.Recovered("the HTTP listener", v)
				safego.Log(logger.Slog())(p)
				listenerErrors <- p
			}
		}()
		logger.Infof("Starting server on %s", config.Server.Addr)
		err := serveMain(httpServer, options.ProxyProtocolV2From, logger)
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			listenerErrors <- err
		}
	}()

	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, syscall.SIGINT, syscall.SIGTERM)
	// Not deferred here: deferred calls run last in, first out, so a defer at
	// this point would end the subscription before the certificate manager,
	// the sessions and the cluster are shut down, and a second signal would
	// then kill the process part way through. Once subscribed, a further
	// signal finds the channel full and is dropped.
	stopShutdownSignals = func() { signal.Stop(sigs) }
	exitCode := 0
	select {
	case err := <-listenerErrors:
		logger.Errorf("HTTP listener failed: %v", err)
		exitCode = 1
	case <-sigs:
	}

	ctx, cancel := context.WithDeadline(context.Background(),
		time.Now().Add(30*time.Second))
	if err := shutdownHTTPServers(ctx, httpServer, acmeHTTPServer); err != nil {
		logger.Errorf("HTTP server shutdown: %v", err)
		var p *safego.PanicError
		if errors.As(err, &p) {
			safego.Log(logger.Slog())(p)
		}
	}
	cancel()

	return exitCode
}

// serveMain reads the PROXY header below TLS. ServeTLS still owns the TLS
// handshake and HTTP/2 negotiation. HTTP-01 has its own plain listener.
// A listed proxy that sends no valid header is logged here: the two ends
// disagree, and every connection through that proxy fails until they do not.
func serveMain(server *http.Server, proxies []*net.IPNet, logger alps.Logger) error {
	ln, err := net.Listen("tcp", server.Addr)
	if err != nil {
		return err
	}
	defer ln.Close()
	if len(proxies) > 0 {
		ln = &proxyV2Listener{Listener: ln, peers: proxies, timeout: server.ReadTimeout,
			rejected: func(peer net.Addr, err error) {
				logger.Warnf("PROXY v2: connection from %s refused, it is listed in proxy_protocol_v2_from and sent no valid header: %v", peer, err)
			}}
	}
	if server.TLSConfig != nil {
		return server.ServeTLS(ln, "", "")
	}
	return server.Serve(ln)
}

// watchSIGHUP registers before slow startup work so log rotation cannot end
// the process while a backend probe or cluster join is still in progress.
func watchSIGHUP(logger alps.Logger) func() {
	sigs := make(chan os.Signal, 1)
	signal.Notify(sigs, syscall.SIGHUP)
	stop := make(chan struct{})
	done := make(chan struct{})
	go func() {
		defer close(done)
		defer func() {
			if v := recover(); v != nil {
				safego.Log(logger.Slog())(safego.Recovered("the SIGHUP watch", v))
			}
		}()
		for {
			select {
			case <-stop:
				return
			case <-sigs:
				reopenLog(logger)
			}
		}
	}()
	return func() {
		signal.Stop(sigs)
		close(stop)
		<-done
	}
}

// reopenLog reopens the log file for SIGHUP. A panic doing so is logged, and
// the next SIGHUP tries again.
func reopenLog(logger alps.Logger) {
	defer func() {
		if v := recover(); v != nil {
			safego.Log(logger.Slog())(safego.Recovered("reopening the log file", v))
		}
	}()
	if reopened, err := logger.Reopen(); err != nil {
		logger.Errorf("SIGHUP: %v", err)
	} else if reopened {
		logger.Info("SIGHUP: log file reopened")
	} else {
		logger.Info("SIGHUP: no log file to reopen")
	}
}

// validateClusterTLS rejects configurations where clustered nodes would have
// no shared certificate source. Clustered Let's Encrypt requires S3 storage:
// with "file" storage each node has a private cert directory the leader never
// writes to, so followers have no certificate source at all.
func validateClusterTLS(clusterEnabled bool, tlsCfg *tlsmanager.Config) error {
	if clusterEnabled && tlsCfg.Provider == tlsmanager.ProviderLetsEncrypt &&
		tlsCfg.LetsEncrypt != nil && tlsCfg.LetsEncrypt.StorageProvider != "s3" {
		return fmt.Errorf("TLS letsencrypt storage_provider must be \"s3\" when clustering is enabled (got %q): file storage is node-local and cannot be shared across the cluster", tlsCfg.LetsEncrypt.StorageProvider)
	}
	return nil
}

// buildTLSConfig converts the config file TLS config to tlsmanager.Config
func buildTLSConfig(cfg TLSConfig) (*tlsmanager.Config, error) {
	tlsCfg := &tlsmanager.Config{
		Enabled:  cfg.Enabled,
		CertFile: cfg.CertFile,
		KeyFile:  cfg.KeyFile,
	}

	// Parse provider
	switch cfg.Provider {
	case "file":
		tlsCfg.Provider = tlsmanager.ProviderFile
	case "letsencrypt":
		tlsCfg.Provider = tlsmanager.ProviderLetsEncrypt
	default:
		return nil, fmt.Errorf("unsupported tls provider: %s", cfg.Provider)
	}

	// Build Let's Encrypt config if using that provider
	if tlsCfg.Provider == tlsmanager.ProviderLetsEncrypt {
		storageProvider := cfg.LetsEncrypt.StorageProvider
		if storageProvider == "" {
			storageProvider = "s3" // Documented default
		}
		tlsCfg.LetsEncrypt = &tlsmanager.LetsEncryptConfig{
			Email:               cfg.LetsEncrypt.Email,
			Domains:             cfg.LetsEncrypt.Domains,
			DefaultDomain:       cfg.LetsEncrypt.DefaultDomain,
			StorageProvider:     storageProvider,
			CacheDir:            cfg.LetsEncrypt.CacheDir,
			SyncIntervalMinutes: cfg.LetsEncrypt.SyncIntervalMinutes,
			ACMEHTTPAddr:        cfg.LetsEncrypt.ACMEHTTPAddr,
			DirectoryURL:        cfg.LetsEncrypt.DirectoryURL,
			WarmRSACerts:        cfg.LetsEncrypt.WarmRSACerts,
			S3: tlsmanager.S3Config{
				Endpoint:  cfg.LetsEncrypt.S3.Endpoint,
				Bucket:    cfg.LetsEncrypt.S3.Bucket,
				AccessKey: cfg.LetsEncrypt.S3.AccessKeyID,
				SecretKey: cfg.LetsEncrypt.S3.SecretAccessKey,
				Region:    cfg.LetsEncrypt.S3.Region,
				Prefix:    cfg.LetsEncrypt.S3.Prefix,
			},
		}
	}

	return tlsCfg, nil
}

type tlsErrorFilter struct {
	logger alps.Logger
	debug  bool
}

func (f *tlsErrorFilter) Write(p []byte) (n int, err error) {
	msg := string(p)
	if strings.Contains(msg, "TLS handshake error") {
		if f.debug {
			f.logger.Debug(strings.TrimSpace(msg))
		}
		return len(p), nil
	}
	f.logger.Error(strings.TrimSpace(msg))
	return len(p), nil
}

// newACMEHTTPServer constructs the dedicated HTTP-01 listener.
func newACMEHTTPServer(addr string, handler http.Handler, options *alps.Options, logger alps.Logger) *http.Server {
	read, write, idle := options.ReadTimeout, options.WriteTimeout, options.IdleTimeout
	if read == 0 {
		read = 10 * time.Second
	}
	if write == 0 {
		write = 60 * time.Second
	}
	if idle == 0 {
		idle = 120 * time.Second
	}
	return &http.Server{Addr: addr, Handler: handler, ReadHeaderTimeout: read, ReadTimeout: read, WriteTimeout: write, IdleTimeout: idle,
		ErrorLog: log.New(&tlsErrorFilter{logger: logger, debug: options.Debug}, "", 0),
	}
}

// shutdownHTTPServers drains both listeners within the same process budget.
// Close connections still active at the deadline before releasing dependencies.
func shutdownHTTPServers(ctx context.Context, servers ...*http.Server) error {
	var wg sync.WaitGroup
	errs := make([]error, len(servers))
	for i, server := range servers {
		if server == nil {
			continue
		}
		wg.Add(1)
		go func(i int, server *http.Server) {
			defer wg.Done()
			defer func() {
				if v := recover(); v != nil {
					errs[i] = safego.Recovered("the HTTP server shutdown", v)
				}
			}()
			if err := server.Shutdown(ctx); err != nil {
				errs[i] = err
				server.Close()
			}
		}(i, server)
	}
	wg.Wait()
	return errors.Join(errs...)
}

// warnWebAuthnOrigins catches deployments that retain localhost origins while
// setting a public RPID. Ports do not affect the relying-party hostname check.
func warnWebAuthnOrigins(logger alps.Logger, rpID string, origins []string) {
	rpID = strings.ToLower(strings.TrimSuffix(rpID, "."))
	for _, origin := range origins {
		u, err := url.Parse(origin)
		if err != nil || u.Hostname() == "" {
			logger.Warnf("WebAuthn: origin %q has no usable hostname; check [webauthn] origins", origin)
			continue
		}
		host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
		if host != rpID && !strings.HasSuffix(host, "."+rpID) {
			logger.Warnf("WebAuthn: origin %q is outside rpid %q; security-key enrolment will fail; set [webauthn] origins to the browser-facing origin", origin, rpID)
		}
	}
}
