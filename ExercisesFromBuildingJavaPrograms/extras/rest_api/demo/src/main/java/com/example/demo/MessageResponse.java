package com.example.demo;

/**
 * Outgoing API representation of a message. Decouples the JSON shape the API returns from the
 * internal entity, so entity changes don't accidentally alter (or leak into) the public API.
 */
public record MessageResponse(Long id, String text, String author) {

  /** Map a persistence entity to its API representation. */
  public static MessageResponse from(Message message) {
    return new MessageResponse(message.getId(), message.getText(), message.getAuthor());
  }
}
