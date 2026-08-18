def duplicate_values(values: list[int]) -> list[int]:
    duplicates: list[int] = []
    for index, value in enumerate(values):
        for other in values[index + 1 :]:
            if value == other and value not in duplicates:
                duplicates.append(value)
    return duplicates