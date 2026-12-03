package org.example.exception;

/** The requested status change is not allowed from the order's current status. Maps to 409. */
public class InvalidOrderStateException extends RuntimeException {
    public InvalidOrderStateException(String message) {
        super(message);
    }
}
