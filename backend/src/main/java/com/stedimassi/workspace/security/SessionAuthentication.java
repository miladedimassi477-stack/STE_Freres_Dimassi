package com.stedimassi.workspace.security;

import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class SessionAuthentication {
    public static final String USER_ID_ATTRIBUTE = "authenticatedUserId";

    private SessionAuthentication() {
    }

    public static Long requireUserId(HttpSession session) {
        Object userId = session.getAttribute(USER_ID_ATTRIBUTE);
        if (userId instanceof Long id) {
            return id;
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in to continue.");
    }
}
