# Credentials in D1 with Argon2

Writer and Owner credentials live in D1 as Argon2 hashes with short-lived tokens; V1 adds no third-party identity provider. One vendor and no extra fee keep the system easy to reason about, but password handling is security-critical code and must be reviewed as such.
