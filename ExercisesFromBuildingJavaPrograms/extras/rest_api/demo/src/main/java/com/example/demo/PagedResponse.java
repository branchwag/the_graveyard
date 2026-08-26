package com.example.demo;

import java.util.List;
import org.springframework.data.domain.Page;

/**
 * A stable, explicit JSON shape for a page of results. We build this from Spring Data's {@link Page}
 * rather than returning the {@code Page} directly, because {@code Page}'s own JSON serialization is
 * considered unstable (it can change between versions).
 */
public record PagedResponse<T>(
    List<T> content,
    int page,
    int size,
    long totalElements,
    int totalPages,
    boolean first,
    boolean last) {

  public static <T> PagedResponse<T> from(Page<T> page) {
    return new PagedResponse<>(
        page.getContent(),
        page.getNumber(),
        page.getSize(),
        page.getTotalElements(),
        page.getTotalPages(),
        page.isFirst(),
        page.isLast());
  }
}
