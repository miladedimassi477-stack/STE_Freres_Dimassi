package com.stedimassi.workspace.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import com.stedimassi.workspace.auth.AuthController.SignInRequest;
import com.stedimassi.workspace.auth.AuthController.UserIdentity;
import com.stedimassi.workspace.alerts.SystemAlertService;
import com.stedimassi.workspace.security.SessionAuthentication;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import com.stedimassi.workspace.user.UserRole;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

class AuthControllerTest {
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final SystemAlertService alerts = mock(SystemAlertService.class);
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private final AuthController controller = new AuthController(users, passwordEncoder, alerts);

    @Test
    void acceptsEmailWhenSubmittedPasswordMatchesStoredHash() {
        AppUser user = mock(AppUser.class);
        HttpServletRequest servletRequest = mock(HttpServletRequest.class);
        HttpSession session = mock(HttpSession.class);
        when(users.findByEmailIgnoreCase("sami@example.com")).thenReturn(Optional.of(user));
        when(user.getPasswordHash()).thenReturn(passwordEncoder.encode("sami123"));
        when(user.getId()).thenReturn(1L);
        when(user.getDisplayName()).thenReturn("Sami");
        when(user.getEmail()).thenReturn("sami@example.com");
        when(user.getRole()).thenReturn(UserRole.USER);
        when(servletRequest.getSession(true)).thenReturn(session);

        UserIdentity identity = controller.signIn(
                new SignInRequest("SAMI@example.com", "sami123"),
                servletRequest
        );

        assertEquals(1L, identity.id());
        assertEquals("Sami", identity.displayName());
        assertEquals("sami@example.com", identity.email());
        assertEquals(UserRole.USER, identity.role());
        verify(servletRequest).changeSessionId();
        verify(session).setAttribute(SessionAuthentication.USER_ID_ATTRIBUTE, 1L);
        verify(users).findByEmailIgnoreCase("sami@example.com");
    }

    @Test
    void rejectsUnknownEmailAndPasswordThatDoesNotMatchHash() {
        String email = "sami@example.com";
        when(users.findByEmailIgnoreCase(email)).thenReturn(Optional.empty());
        ResponseStatusException missingUser = assertThrows(
                ResponseStatusException.class,
                () -> controller.signIn(new SignInRequest(email, "sami123"), mock(HttpServletRequest.class))
        );
        assertEquals(HttpStatus.UNAUTHORIZED, missingUser.getStatusCode());

        AppUser user = mock(AppUser.class);
        when(users.findByEmailIgnoreCase(email)).thenReturn(Optional.of(user));
        when(user.getPasswordHash()).thenReturn(passwordEncoder.encode("different-password"));
        ResponseStatusException wrongPassword = assertThrows(
                ResponseStatusException.class,
                () -> controller.signIn(new SignInRequest(email, "sami123"), mock(HttpServletRequest.class))
        );
        assertEquals(HttpStatus.UNAUTHORIZED, wrongPassword.getStatusCode());
        verify(alerts, org.mockito.Mockito.times(2)).failedSignIn(email, null);
    }
}
