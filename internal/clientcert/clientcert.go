// Package clientcert loads the TLS client certificate ALPS presents to a mail
// server that asks for one.
//
// The certificate identifies the ALPS installation, not the user: every
// session presents the same one, and still signs in with the user's own
// password.
package clientcert

import (
	"crypto/tls"
	"errors"
	"fmt"
)

// Load reads a certificate chain and its private key from PEM files. With
// neither file named it returns nil, and no certificate is presented. Naming
// one without the other is an error, as is a key that does not match the
// certificate.
func Load(certFile, keyFile string) (*tls.Certificate, error) {
	switch {
	case certFile == "" && keyFile == "":
		return nil, nil
	case certFile == "":
		return nil, errors.New("client_key_file is set without client_cert_file")
	case keyFile == "":
		return nil, errors.New("client_cert_file is set without client_key_file")
	}
	cert, err := tls.LoadX509KeyPair(certFile, keyFile)
	if err != nil {
		return nil, fmt.Errorf("load client certificate: %w", err)
	}
	return &cert, nil
}

// Config returns a TLS configuration that presents cert whenever the server
// asks for a client certificate, or nil when cert is nil. It names no server:
// the dial sets ServerName, and the server's certificate is verified as
// without it.
//
// The certificate is presented even when it does not match the CAs the server
// lists as acceptable, which crypto/tls would otherwise answer by sending
// none: a chain written without its intermediate, or a server whose list is
// incomplete, would leave the handshake to fail with a missing certificate,
// not the server's verdict on this one.
func Config(cert *tls.Certificate) *tls.Config {
	if cert == nil {
		return nil
	}
	return &tls.Config{
		GetClientCertificate: func(*tls.CertificateRequestInfo) (*tls.Certificate, error) {
			return cert, nil
		},
	}
}
