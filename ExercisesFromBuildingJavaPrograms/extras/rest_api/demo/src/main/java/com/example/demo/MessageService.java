package com.example.demo;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

/**
 * Business logic for messages. Sits between the controller (HTTP concerns) and the repository
 * (database concerns), so the controller stays thin and the logic is reusable/testable on its own.
 */
@Service
public class MessageService {

  private final MessageRepository repository;

  public MessageService(MessageRepository repository) {
    this.repository = repository;
  }

  public Page<Message> findAll(Pageable pageable) {
    return repository.findAll(pageable);
  }

  public Optional<Message> findById(Long id) {
    return repository.findById(id);
  }

  public Message create(MessageRequest request) {
    Message message = new Message(request.text(), request.author());
    return repository.save(message);
  }

  /** Returns the updated entity, or empty if no message with that id exists. */
  public Optional<Message> update(Long id, MessageRequest request) {
    return repository
        .findById(id)
        .map(
            existing -> {
              existing.setText(request.text());
              existing.setAuthor(request.author());
              return repository.save(existing);
            });
  }

  /** Returns true if a message was deleted, false if the id didn't exist. */
  public boolean delete(Long id) {
    if (!repository.existsById(id)) {
      return false;
    }
    repository.deleteById(id);
    return true;
  }
}
