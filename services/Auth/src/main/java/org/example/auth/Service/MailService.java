package org.example.auth.Service;

import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Service;

import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Sends account emails (invitations, password reset, email verification) over SMTP.
 *
 * Configure with SMTP_HOST, SMTP_PORT (587), SMTP_USERNAME, SMTP_PASSWORD, SMTP_STARTTLS (true), MAIL_FROM.
 * Without SMTP_HOST nothing is sent: the message, including its link, is written to this service's log
 * instead, so a self-hosted admin can still pass links on (docker compose logs auth-service).
 * Emails go out on a background thread, so response times don't reveal whether an account exists.
 */
@Service
@Slf4j
public class MailService {

    private final JavaMailSenderImpl sender;
    private final String from;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "mail-sender");
        t.setDaemon(true);
        return t;
    });

    public MailService(@Value("${SMTP_HOST:}") String host,
                       @Value("${SMTP_PORT:587}") int port,
                       @Value("${SMTP_USERNAME:}") String username,
                       @Value("${SMTP_PASSWORD:}") String password,
                       @Value("${SMTP_STARTTLS:true}") boolean startTls,
                       @Value("${MAIL_FROM:InventoryOS <no-reply@localhost>}") String from) {
        this.from = from;
        if (host == null || host.isBlank()) {
            this.sender = null;
            log.warn("SMTP_HOST is not set: account emails will be written to this log instead of being sent");
            return;
        }
        JavaMailSenderImpl s = new JavaMailSenderImpl();
        s.setHost(host.trim());
        s.setPort(port);
        if (username != null && !username.isBlank()) {
            s.setUsername(username);
            s.setPassword(password);
        }
        Properties props = s.getJavaMailProperties();
        props.put("mail.smtp.auth", String.valueOf(username != null && !username.isBlank()));
        props.put("mail.smtp.starttls.enable", String.valueOf(startTls));
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        this.sender = s;
    }

    public boolean isConfigured() {
        return sender != null;
    }

    public void send(String to, String subject, String body) {
        if (sender == null) {
            log.warn("Email not sent (SMTP not configured). To: {} | Subject: {}\n{}", to, subject, body);
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject(subject);
        message.setText(body);
        executor.submit(() -> {
            try {
                sender.send(message);
                log.info("Sent '{}' to {}", subject, to);
            } catch (Exception e) {
                log.error("Could not send '{}' to {}: {}", subject, to, e.getMessage());
            }
        });
    }

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
