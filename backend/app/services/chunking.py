MIN_CHARS = 300   # very short pages (slides) are merged with the next ones
MAX_CHARS = 1500  # long pages are split into pieces of about this size
OVERLAP = 150


def split_text(text: str) -> list[str]:
    if len(text) <= MAX_CHARS:
        return [text]
    pieces = []
    start = 0
    while start < len(text):
        end = min(start + MAX_CHARS, len(text))
        if end < len(text):
            cut = text.rfind(" ", start + MAX_CHARS // 2, end)
            if cut != -1:
                end = cut
        piece = text[start:end].strip()
        if piece:
            pieces.append(piece)
        if end >= len(text):
            break
        start = max(end - OVERLAP, start + 1)
    return pieces


def build_chunks(pages: list[dict]) -> list[dict]:
    """Group page text into chunks. Every chunk keeps the page range it came from."""
    chunks = []
    text = ""
    first_page = None
    last_page = None
    for page in pages:
        page_text = (page.get("text") or "").strip()
        if not page_text:
            continue
        if first_page is None:
            first_page = page["page_number"]
        last_page = page["page_number"]
        text = f"{text}\n{page_text}" if text else page_text
        if len(text) >= MIN_CHARS:
            for piece in split_text(text):
                chunks.append({"page_start": first_page, "page_end": last_page, "content": piece})
            text, first_page, last_page = "", None, None
    if text:
        for piece in split_text(text):
            chunks.append({"page_start": first_page, "page_end": last_page, "content": piece})
    return chunks
