package com.example.demo;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Incoming API payload for creating/updating a message. Validation lives here (on the API boundary),
 * not on the persistence entity. Note there is no {@code id} — clients never choose the id.
 */
public record MessageRequest(
    @NotBlank(message = "text must not be empty")
        @Size(max = 280, message = "text must be 280 characters or fewer")
        String text,
    @NotBlank(message = "author must not be empty") String author) {}
