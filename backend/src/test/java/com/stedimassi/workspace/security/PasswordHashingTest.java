package com.stedimassi.workspace.security;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.junit.jupiter.api.Test;

class PasswordHashingTest {
    @Test
    void verifiesPasswordsAgainstBcryptHashes() {
        BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
        String password = "correct horse battery staple";

        String encoded = encoder.encode(password);

        assertNotEquals(password, encoded);
        assertTrue(encoder.matches(password, encoded));
    }
}
