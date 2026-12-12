package com.stedimassi.workspace.alerts;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class SystemAlertService {
    private static final Logger logger = LoggerFactory.getLogger(SystemAlertService.class);
    private static final Duration ALERT_COOLDOWN = Duration.ofMinutes(5);

    private final ObjectProvider<JavaMailSender> mailSenders;
    private final String mailHost;
    private final String from;
    private final String recipient;
    private final ConcurrentMap<String, Instant> lastSent = new ConcurrentHashMap<>();

    public SystemAlertService(
            ObjectProvider<JavaMailSender> mailSenders,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${app.alerts.email.from:}") String from,
            @Value("${app.alerts.email.to:}") String recipient
    ) {
        this.mailSenders = mailSenders;
        this.mailHost = mailHost;
        this.from = from;
        this.recipient = recipient;
    }

    public void failedSignIn(String email, String remoteAddress) {
        send(
                "failed-sign-in",
                "STE Dimassi: failed sign-in",
                "A sign-in attempt failed for " + safe(email) + " from " + safe(remoteAddress) + "."
        );
    }

    public void apiError(String path, String exceptionType, String details) {
        send(
                "api-error",
                "STE Dimassi: API error",
                "An unexpected API error occurred at " + safe(path) + ".\n"
                        + "Error: " + safe(exceptionType) + "\n"
                        + "Details: " + safe(details)
        );
    }

    public void lowDiskSpace(String path, double freePercent, long freeBytes, long totalBytes) {
        send(
                "low-disk-space",
                "STE Dimassi: low disk space",
                String.format(
                        "The monitored path %s has %.1f%% free (%d bytes of %d bytes).",
                        safe(path),
                        freePercent,
                        freeBytes,
                        totalBytes
                )
        );
    }

    private void send(String alertKey, String subject, String body) {
        Instant now = Instant.now();
        Instant previous = lastSent.putIfAbsent(alertKey, now);
        if (previous != null) {
            if (Duration.between(previous, now).compareTo(ALERT_COOLDOWN) < 0) return;
            if (!lastSent.replace(alertKey, previous, now)) return;
        }

        if (recipient.isBlank() || mailHost.isBlank()) {
            logger.warn("Alert '{}' was not emailed: SMTP host or alert recipient is not configured.", alertKey);
            return;
        }

        JavaMailSender sender = mailSenders.getIfAvailable();
        if (sender == null) {
            logger.error("Alert '{}' was not emailed because no JavaMailSender is available.", alertKey);
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        if (!from.isBlank()) message.setFrom(from);
        message.setTo(recipient);
        message.setSubject(subject);
        message.setText(body);
        try {
            sender.send(message);
        } catch (MailException exception) {
            logger.error("Could not send system alert '{}'.", alertKey, exception);
        }
    }

    private String safe(String value) {
        return value == null || value.isBlank() ? "unknown" : value.replaceAll("[\\r\\n]", " ");
    }
}
