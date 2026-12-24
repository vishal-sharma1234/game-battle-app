package session

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

const sessionLifetime = 30 * 24 * time.Hour

type Manager struct {
	secret []byte
	now    func() time.Time
}

type claims struct {
	UserID string `json:"sub"`
	Expiry int64  `json:"exp"`
}

func New(secret []byte) (*Manager, error) {
	if len(secret) < 32 {
		return nil, errors.New("session signing secret must be at least 32 bytes")
	}
	return &Manager{secret: append([]byte(nil), secret...), now: time.Now}, nil
}

func (m *Manager) Issue() (string, string, error) {
	id := make([]byte, 16)
	if _, err := rand.Read(id); err != nil {
		return "", "", err
	}
	userID := hex.EncodeToString(id)
	data, err := json.Marshal(claims{UserID: userID, Expiry: m.now().Add(sessionLifetime).Unix()})
	if err != nil {
		return "", "", err
	}
	payload := base64.RawURLEncoding.EncodeToString(data)
	signature := m.sign(payload)
	return userID, payload + "." + base64.RawURLEncoding.EncodeToString(signature), nil
}

func (m *Manager) Verify(token string) (string, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 2 {
		return "", errors.New("invalid session token")
	}
	signature, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || !hmac.Equal(signature, m.sign(parts[0])) {
		return "", errors.New("invalid session token")
	}
	payload, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return "", errors.New("invalid session token")
	}
	var tokenClaims claims
	if err := json.Unmarshal(payload, &tokenClaims); err != nil ||
		tokenClaims.UserID == "" || tokenClaims.Expiry <= m.now().Unix() {
		return "", errors.New("expired or invalid session token")
	}
	return tokenClaims.UserID, nil
}

func (m *Manager) sign(payload string) []byte {
	mac := hmac.New(sha256.New, m.secret)
	_, _ = mac.Write([]byte(payload))
	return mac.Sum(nil)
}
