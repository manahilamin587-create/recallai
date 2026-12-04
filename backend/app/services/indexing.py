from app.services.ai import embed_texts
from app.services.chunking import build_chunks
from app.supabase_client import supabase


def index_document(doc_id: str, user_id: str) -> None:
    """Split a document into chunks, embed them and mark the document ready."""
    try:
        pages = (
            supabase.table("document_pages")
            .select("page_number,text")
            .eq("document_id", doc_id)
            .order("page_number")
            .execute()
            .data
        )
        chunks = build_chunks(pages)
        if not chunks:
            raise ValueError("No text to index.")
        vectors = embed_texts([c["content"] for c in chunks], "RETRIEVAL_DOCUMENT")

        supabase.table("document_chunks").delete().eq("document_id", doc_id).execute()
        rows = [
            {
                "document_id": doc_id,
                "user_id": user_id,
                "chunk_index": i,
                "page_start": chunk["page_start"],
                "page_end": chunk["page_end"],
                "content": chunk["content"],
                "embedding": vectors[i],
            }
            for i, chunk in enumerate(chunks)
        ]
        for i in range(0, len(rows), 50):
            supabase.table("document_chunks").insert(rows[i : i + 50]).execute()
        supabase.table("documents").update({"status": "ready"}).eq("id", doc_id).execute()
        print(f"Indexed {doc_id}: {len(rows)} chunks")
    except Exception as error:
        print(f"Indexing failed for {doc_id}: {error!r}")
        supabase.table("documents").update({"status": "failed"}).eq("id", doc_id).execute()
