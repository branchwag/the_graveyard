package com.example.demo;

import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/messages") // base path for every handler below
public class MessageController {

  private final MessageService service;

  public MessageController(MessageService service) {
    this.service = service;
  }

  // e.g. GET /api/messages?page=0&size=20  -> a page of results plus metadata
  @GetMapping
  public PagedResponse<MessageResponse> getMessages(
      @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
    // Clamp inputs so bad values can't crash (PageRequest requires page >= 0, size >= 1)
    int safePage = Math.max(page, 0);
    int safeSize = Math.min(Math.max(size, 1), 100); // cap at 100 to protect the server

    Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by("id").ascending());
    Page<Message> result = service.findAll(pageable);
    return PagedResponse.from(result.map(MessageResponse::from));
  }

  @GetMapping("/{id}")
  public ResponseEntity<MessageResponse> getMessage(@PathVariable Long id) {
    return service
        .findById(id)
        .map(MessageResponse::from)
        .map(ResponseEntity::ok)
        .orElseGet(() -> ResponseEntity.notFound().build());
  }

  @PostMapping
  public ResponseEntity<MessageResponse> addMessage(@Valid @RequestBody MessageRequest request) {
    Message saved = service.create(request);
    URI location = URI.create("/api/messages/" + saved.getId());
    return ResponseEntity.created(location).body(MessageResponse.from(saved));
  }

  @PutMapping("/{id}")
  public ResponseEntity<MessageResponse> updateMessage(
      @PathVariable Long id, @Valid @RequestBody MessageRequest request) {
    return service
        .update(id, request)
        .map(MessageResponse::from)
        .map(ResponseEntity::ok)
        .orElseGet(() -> ResponseEntity.notFound().build());
  }

  @DeleteMapping("/{id}")
  public ResponseEntity<Void> deleteMessage(@PathVariable Long id) {
    return service.delete(id)
        ? ResponseEntity.noContent().build()
        : ResponseEntity.notFound().build();
  }
}
