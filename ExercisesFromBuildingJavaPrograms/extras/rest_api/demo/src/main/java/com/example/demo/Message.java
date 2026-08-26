package com.example.demo;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

/**
 * Persistence model: maps to a database table. This is an internal type — the API never exposes it
 * directly. Incoming/outgoing JSON uses the MessageRequest / MessageResponse DTOs instead.
 */
@Entity
public class Message {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  private String text;
  private String author;

  protected Message() {} // JPA requires a no-arg constructor

  public Message(String text, String author) {
    this.text = text;
    this.author = author;
  }

  public Long getId() {
    return id;
  }

  public String getText() {
    return text;
  }

  public String getAuthor() {
    return author;
  }

  public void setText(String text) {
    this.text = text;
  }

  public void setAuthor(String author) {
    this.author = author;
  }
}
