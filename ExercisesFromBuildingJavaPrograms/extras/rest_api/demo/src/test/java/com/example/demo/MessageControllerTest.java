package com.example.demo;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/**
 * End-to-end tests that boot the full application (controller + service + repository + in-memory DB)
 * and drive it through HTTP using MockMvc — no running server or curl required.
 */
@SpringBootTest
@AutoConfigureMockMvc
class MessageControllerTest {

  @Autowired private MockMvc mockMvc;

  @Test
  void createReturns201WithBodyAndLocation() throws Exception {
    mockMvc
        .perform(
            post("/api/messages")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"hello\",\"author\":\"Neo\"}"))
        .andExpect(status().isCreated())
        .andExpect(header().exists("Location"))
        .andExpect(jsonPath("$.id").exists())
        .andExpect(jsonPath("$.text").value("hello"))
        .andExpect(jsonPath("$.author").value("Neo"));
  }

  @Test
  void validationRejectsEmptyFieldsWith400() throws Exception {
    mockMvc
        .perform(
            post("/api/messages")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"\",\"author\":\"\"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("Validation failed"))
        .andExpect(jsonPath("$.fields.text").exists())
        .andExpect(jsonPath("$.fields.author").exists());
  }

  @Test
  void getMissingIdReturns404() throws Exception {
    mockMvc.perform(get("/api/messages/999999")).andExpect(status().isNotFound());
  }

  @Test
  void listIsPaginated() throws Exception {
    for (int i = 0; i < 3; i++) {
      mockMvc
          .perform(
              post("/api/messages")
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{\"text\":\"m" + i + "\",\"author\":\"A\"}"))
          .andExpect(status().isCreated());
    }

    mockMvc
        .perform(get("/api/messages").param("page", "0").param("size", "2"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.page").value(0))
        .andExpect(jsonPath("$.size").value(2))
        .andExpect(jsonPath("$.content.length()").value(2)) // page holds exactly `size` items
        .andExpect(jsonPath("$.first").value(true))
        .andExpect(jsonPath("$.totalElements").isNumber())
        .andExpect(jsonPath("$.totalPages").isNumber());
  }

  @Test
  void fullLifecycleCreateUpdateDelete() throws Exception {
    // create
    String location =
        mockMvc
            .perform(
                post("/api/messages")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"text\":\"first draft\",\"author\":\"Neo\"}"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getHeader("Location");

    // update
    mockMvc
        .perform(
            put(location)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"edited version\",\"author\":\"Neo\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.text").value("edited version"));

    // confirm the edit stuck
    mockMvc.perform(get(location)).andExpect(status().isOk())
        .andExpect(jsonPath("$.text").value("edited version"));

    // delete -> 204
    mockMvc.perform(delete(location)).andExpect(status().isNoContent());

    // gone -> 404
    mockMvc.perform(get(location)).andExpect(status().isNotFound());
  }
}
