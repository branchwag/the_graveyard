package com.example.demo;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController // this class handles web requests, returns data directly in the HTTP response
public class HelloController {
  // GET, path
  @GetMapping("/api/hello")
  public String hello() {
    return "Hello, REST API!";
  }

  @GetMapping("/api/greeting")
  public Greeting greeting() {
    return new Greeting("Hello, REST API!", "English");
  }

  @GetMapping("/api/greeting/{name}")
  public Greeting greetByPath(@PathVariable String name) {
    return new Greeting("Hello, " + name + "!", "English");
  }

  @GetMapping("/api/hello-query")
  public Greeting greetByQuery(@RequestParam(defaultValue = "World") String name) {
    return new Greeting("Hello, " + name + "!", "English");
  }
}
