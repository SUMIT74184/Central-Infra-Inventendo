package com.example.microservice1.Exception;

/** The request is valid but conflicts with current state (duplicate code, wrong status, ...). Maps to 409. */
public class ConflictException extends RuntimeException {
    public ConflictException(String message) {
        super(message);
    }
}
