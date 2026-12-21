package com.stedimassi.workspace.auth;

import java.util.Locale;

import com.stedimassi.workspace.alerts.SystemAlertService;
import com.stedimassi.workspace.security.SessionAuthentication;
import com.stedimassi.workspace.user.AppUser;
import com.stedimassi.workspace.user.AppUserRepository;
import com.stedimassi.workspace.user.UserRole;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.ResponseEntity;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final SystemAlertService alerts;

    public AuthController(
            AppUserRepository users,
            PasswordEncoder passwordEncoder,
            SystemAlertService alerts
    ) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.alerts = alerts;
    }

    @PostMapping("/login")
    @Operation(description = """
            Sign in before calling protected operations. Swagger UI retains the session cookie when
            requests use the same host.
            """)
    public UserIdentity signIn(
            @Valid @RequestBody SignInRequest request,
            HttpServletRequest servletRequest
    ) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        AppUser user = users.findByEmailIgnoreCase(email)
                .filter(account -> passwordEncoder.matches(request.password(), account.getPasswordHash()))
                .orElse(null);
        if (user == null) {
            alerts.failedSignIn(email, servletRequest.getRemoteAddr());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }

        HttpSession session = servletRequest.getSession(true);
        servletRequest.changeSessionId();
        session.setAttribute(SessionAuthentication.USER_ID_ATTRIBUTE, user.getId());
        return new UserIdentity(user.getId(), user.getDisplayName(), user.getEmail(), user.getRole());
    }

    @GetMapping("/csrf")
    @Operation(description = """
            Execute this once before signing in from Swagger UI. It initializes the CSRF cookie used
            automatically for write requests.
            """)
    public CsrfResponse csrfToken(@Parameter(hidden = true) CsrfToken csrfToken) {
        return new CsrfResponse(csrfToken.getToken());
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void signOut(HttpSession session) {
        SessionAuthentication.requireUserId(session);
        session.invalidate();
    }

    public record SignInRequest(
            @NotBlank @Email @Schema(example = "sami@stedimassi.local") String email,
            @NotBlank @Schema(example = "sami123", format = "password") String password
    ) {
    }

    public record CsrfResponse(String token) {
    }

    public record UserIdentity(Long id, String displayName, String email, UserRole role) {
    }

    public record ErrorResponse(String message) {
    }
}

@RestControllerAdvice
class AuthExceptionHandler {
    private static final Logger logger = LoggerFactory.getLogger(AuthExceptionHandler.class);
    private final SystemAlertService alerts;

    AuthExceptionHandler(SystemAlertService alerts) {
        this.alerts = alerts;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<AuthController.ErrorResponse> handleInvalidRequest() {
        return ResponseEntity.badRequest()
                .body(new AuthController.ErrorResponse("Enter a valid email address and password."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<AuthController.ErrorResponse> handleUnexpectedError(
            Exception exception,
            HttpServletRequest request
    ) {
        if (exception instanceof ResponseStatusException statusException
                && statusException.getStatusCode().is4xxClientError()) {
            return ResponseEntity.status(statusException.getStatusCode())
                    .body(new AuthController.ErrorResponse(statusException.getReason()));
        }
        logger.error("Unexpected API error at {}", request.getRequestURI(), exception);
        alerts.apiError(
                request.getRequestURI(),
                exception.getClass().getSimpleName(),
                exception.getMessage()
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new AuthController.ErrorResponse("An unexpected server error occurred."));
    }
}
