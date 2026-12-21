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
    private static final String ROLE = "APP_BOOTSTRAP_USER_ROLE";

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
        String roleName = environment.getProperty(ROLE);

        if (!hasText(name) && !hasText(email) && !hasText(password) && !hasText(roleName)) {
            return;
        }
        if (!hasText(name) || !hasText(email) || !hasText(password)) {
            throw new IllegalStateException(
                    "Set all bootstrap user identity and password environment variables or leave them unset."
            );
        }
        if (password.length() < 12) {
            throw new IllegalStateException("The bootstrap password must be at least 12 characters.");
        }

        UserRole role;
        try {
            role = hasText(roleName) ? UserRole.valueOf(roleName.trim().toUpperCase(Locale.ROOT)) : UserRole.USER;
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("The bootstrap user role must be USER or ADMIN.", exception);
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        var existingUser = users.findByEmailIgnoreCase(normalizedEmail);
        if (existingUser.isPresent()) {
            if (existingUser.get().getRole() != role) {
                throw new IllegalStateException(
                        "The configured bootstrap account already exists with a different role."
                );
            }
            return;
        }
        users.save(new AppUser(name.trim(), normalizedEmail, passwordEncoder.encode(password), role));
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
