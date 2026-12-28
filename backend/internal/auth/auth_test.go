package auth

import (
	"testing"
	"time"
)

func TestPasswordHashingAndTokenLifecycle(t *testing.T) {
	hash, err := HashPassword("SuperSecret123!")
	if err != nil {
		t.Fatalf("HashPassword failed: %v", err)
	}
	if !CheckPassword(hash, "SuperSecret123!") {
		t.Fatal("expected CheckPassword to succeed for matching password")
	}
	if CheckPassword(hash, "WrongPassword") {
		t.Fatal("expected CheckPassword to fail for wrong password")
	}

	secret := ResolveSecret("test-secret-key")
	tok, err := SignToken(secret, Claims{UserID: 1, Email: "a@b.com", Name: "Alice", Role: "admin"}, time.Hour)
	if err != nil {
		t.Fatalf("SignToken failed: %v", err)
	}

	claims, err := VerifyToken(secret, tok)
	if err != nil {
		t.Fatalf("VerifyToken failed: %v", err)
	}
	if claims.UserID != 1 || claims.Role != "admin" {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	if _, err := VerifyToken([]byte("wrong-secret"), tok); err == nil {
		t.Fatal("expected VerifyToken to fail with wrong secret")
	}
}
