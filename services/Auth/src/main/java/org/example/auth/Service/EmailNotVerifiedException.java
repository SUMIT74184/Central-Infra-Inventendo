package org.example.auth.Service;

/** Sign-in refused because the account's email address hasn't been confirmed (EMAIL_VERIFICATION=required). */
public class EmailNotVerifiedException extends RuntimeException {
    public EmailNotVerifiedException(String message) {
        super(message);
    }
}
