// Package netguard restricts untrusted outbound connections to public addresses.
package netguard

import (
	"errors"
	"net"
	"syscall"
)

// ErrBlockedAddress marks a destination that an untrusted outbound URL may
// not reach: loopback, private, link-local or another reserved address.
var ErrBlockedAddress = errors.New("destination address is not permitted")

// extraBlockedCIDRs covers ranges not classified by the net.IP helpers below
// including IPv6 transition mechanisms that can translate to IPv4.
var extraBlockedCIDRs = func() []*net.IPNet {
	var nets []*net.IPNet
	for _, cidr := range []string{
		"0.0.0.0/8",       // "this network"; Linux connects 0.0.0.0 to the local host
		"100.64.0.0/10",   // RFC 6598 carrier-grade NAT
		"192.0.0.0/24",    // IETF protocol assignments
		"198.18.0.0/15",   // RFC 2544 benchmarking
		"240.0.0.0/4",     // reserved
		"::/96",           // IPv4-compatible IPv6
		"::ffff:0:0:0/96", // IPv4-translated (SIIT)
		"64:ff9b::/96",    // well-known NAT64 prefix
		"64:ff9b:1::/48",  // local-use NAT64 prefix
		"100::/64",        // discard-only
		"2001::/32",       // Teredo
		"2001:2::/48",     // benchmarking
		"2001:10::/28",    // deprecated ORCHID
		"2001:20::/28",    // ORCHIDv2
		"2001:db8::/32",   // documentation
		"2002::/16",       // 6to4
		"3fff::/20",       // documentation (RFC 9637)
		"5f00::/16",       // SRv6 SIDs (RFC 9602)
		"fec0::/10",       // deprecated site-local
	} {
		if _, n, err := net.ParseCIDR(cidr); err == nil {
			nets = append(nets, n)
		}
	}
	return nets
}()

// IsDisallowedIP reports whether an IP must not be dialed by the safe client.
func IsDisallowedIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	if ip.IsLoopback() || ip.IsPrivate() || ip.IsUnspecified() ||
		ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsMulticast() {
		return true
	}
	for _, n := range extraBlockedCIDRs {
		if n.Contains(ip) {
			return true
		}
	}
	return false
}

// PublicDialControl runs after DNS resolution, on the concrete address that will
// be connected to. Validating the resolved IP here (rather than the URL host)
// defeats DNS rebinding and redirect-to-internal-IP tricks.
func PublicDialControl(network, address string, _ syscall.RawConn) error {
	if network != "tcp4" && network != "tcp6" && network != "tcp" {
		return ErrBlockedAddress
	}
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return err
	}
	if IsDisallowedIP(net.ParseIP(host)) {
		return ErrBlockedAddress
	}
	return nil
}
