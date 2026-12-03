package com.example.microservice1.Exception;

/** A tenant-scoped resource (supplier, purchase order, ...) does not exist for this tenant. Maps to 404. */
public class ResourceNotFoundException extends RuntimeException {
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
