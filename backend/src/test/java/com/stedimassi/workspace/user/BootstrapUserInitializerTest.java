package com.stedimassi.workspace.user;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class BootstrapUserInitializerTest {
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);

    @Test
    void createsConfiguredAdministratorWithAnEncodedPassword() {
        Environment environment = environment("long-test-password");
        when(users.findByEmailIgnoreCase("miled@stedimassi.local")).thenReturn(Optional.empty());

        new BootstrapUserInitializer(environment, users, passwordEncoder)
                .run(mock(ApplicationArguments.class));

        ArgumentCaptor<AppUser> savedUser = ArgumentCaptor.forClass(AppUser.class);
        verify(users).save(savedUser.capture());
        assertEquals(UserRole.ADMIN, savedUser.getValue().getRole());
        assertTrue(passwordEncoder.matches("long-test-password", savedUser.getValue().getPasswordHash()));
    }

    @Test
    void rejectsBootstrapPasswordsShorterThanTwelveCharacters() {
        Environment environment = environment("short-pass");

        assertThrows(
                IllegalStateException.class,
                () -> new BootstrapUserInitializer(environment, users, passwordEncoder)
                        .run(mock(ApplicationArguments.class))
        );
    }

    private Environment environment(String password) {
        Environment environment = mock(Environment.class);
        when(environment.getProperty("APP_BOOTSTRAP_USER_NAME")).thenReturn("Miled");
        when(environment.getProperty("APP_BOOTSTRAP_USER_EMAIL")).thenReturn("miled@stedimassi.local");
        when(environment.getProperty("APP_BOOTSTRAP_USER_PASSWORD")).thenReturn(password);
        when(environment.getProperty("APP_BOOTSTRAP_USER_ROLE")).thenReturn("ADMIN");
        return environment;
    }
}
