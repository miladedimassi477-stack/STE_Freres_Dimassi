package com.stedimassi.workspace.user;

import java.util.Locale;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class BootstrapUserInitializer implements ApplicationRunner {
    private static final String NAME = "APP_BOOTSTRAP_USER_NAME";
    private static final String EMAIL = "APP_BOOTSTRAP_USER_EMAIL";
    private static final String PASSWORD = "APP_BOOTSTRAP_USER_PASSWORD";

    private final Environment environment;
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;

    public BootstrapUserInitializer(
            Environment environment,
            AppUserRepository users,
            PasswordEncoder passwordEncoder
    ) {
        this.environment = environment;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String name = environment.getProperty(NAME);
        String email = environment.getProperty(EMAIL);
        String password = environment.getProperty(PASSWORD);

        if (!hasText(name) && !hasText(email) && !hasText(password)) {
            return;
        }
        if (!hasText(name) || !hasText(email) || !hasText(password)) {
            throw new IllegalStateException(
                    "Set all three bootstrap user environment variables or leave all unset."
            );
        }
        if (password.length() < 12) {
            throw new IllegalStateException("The bootstrap password must be at least 12 characters.");
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        if (users.findByEmailIgnoreCase(normalizedEmail).isEmpty()) {
            users.save(new AppUser(name.trim(), normalizedEmail, passwordEncoder.encode(password)));
        }
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
