import uuid

import fitz  # PyMuPDF
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile

from app.auth import get_current_user
from app.config import MAX_PAGES, MAX_UPLOAD_MB, PLAN_LIMITS
from app.services.indexing import index_document
from app.supabase_client import supabase

router = APIRouter(prefix="/api/documents", tags=["documents"])

BUCKET = "documents"


def get_plan(user_id: str) -> str:
    result = supabase.table("profiles").select("plan").eq("id", user_id).execute()
    return result.data[0]["plan"] if result.data else "free"


def own_document(doc_id: str, user_id: str) -> dict:
    try:
        result = (
            supabase.table("documents").select("*").eq("id", doc_id).eq("user_id", user_id).execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Document not found.")
    if not result.data:
        raise HTTPException(status_code=404, detail="Document not found.")
    return result.data[0]


@router.get("")
def list_documents(user=Depends(get_current_user)):
    plan = get_plan(user["id"])
    result = (
        supabase.table("documents")
        .select("*")
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .execute()
    )
    return {
        "plan": plan,
        "limit": PLAN_LIMITS[plan]["max_documents"],
        "count": len(result.data),
        "documents": result.data,
    }


@router.post("/upload", status_code=201)
def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    doc_kind: str = Form(default="notes"),
    user=Depends(get_current_user),
):
    kind = doc_kind if doc_kind in ("notes", "past_paper") else "notes"
    filename = file.filename or "document.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    data = file.file.read()
    if len(data) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File is larger than {MAX_UPLOAD_MB} MB.")

    # Plan limit
    plan = get_plan(user["id"])
    limit = PLAN_LIMITS[plan]["max_documents"]
    if limit is not None:
        count = (
            supabase.table("documents").select("id", count="exact").eq("user_id", user["id"]).execute().count
        )
        if count >= limit:
            raise HTTPException(
                status_code=403,
                detail=f"The {plan} plan allows {limit} documents. Upgrade to add more.",
            )

    # Read the PDF and extract text page by page
    try:
        pdf = fitz.open(stream=data, filetype="pdf")
    except Exception:
        raise HTTPException(status_code=400, detail="This file could not be read as a PDF.")
    if pdf.page_count > MAX_PAGES:
        pdf.close()
        raise HTTPException(status_code=413, detail=f"PDFs are limited to {MAX_PAGES} pages.")
    pages = [pdf[i].get_text().replace("\x00", "").strip() for i in range(pdf.page_count)]
    pdf.close()
    if sum(len(text) for text in pages) < 50:
        raise HTTPException(
            status_code=422,
            detail="No readable text found. Scanned PDFs are not supported yet.",
        )

    # Store the file privately, then save the records
    storage_path = f"{user['id']}/{uuid.uuid4()}.pdf"
    supabase.storage.from_(BUCKET).upload(storage_path, data, {"content-type": "application/pdf"})
    try:
        title = filename.rsplit(".", 1)[0][:120] or "Untitled"
        document = (
            supabase.table("documents")
            .insert(
                {
                    "user_id": user["id"],
                    "title": title,
                    "filename": filename,
                    "storage_path": storage_path,
                    "page_count": len(pages),
                    "status": "processing",
                    "doc_kind": kind,
                }
            )
            .execute()
            .data[0]
        )
        rows = [
            {"document_id": document["id"], "page_number": i + 1, "text": text}
            for i, text in enumerate(pages)
        ]
        supabase.table("document_pages").insert(rows).execute()
        supabase.table("usage_logs").insert({"user_id": user["id"], "action": "upload"}).execute()
    except Exception:
        supabase.storage.from_(BUCKET).remove([storage_path])
        raise HTTPException(status_code=500, detail="Could not save the document.")

    # Chunking and embedding run in the background; the status changes to ready when done
    background_tasks.add_task(index_document, document["id"], user["id"])
    return document


@router.post("/{doc_id}/index")
def reindex_document(doc_id: str, background_tasks: BackgroundTasks, user=Depends(get_current_user)):
    document = own_document(doc_id, user["id"])
    supabase.table("documents").update({"status": "processing"}).eq("id", doc_id).execute()
    background_tasks.add_task(index_document, doc_id, user["id"])
    document["status"] = "processing"
    return document


@router.get("/{doc_id}/pages")
def get_pages(doc_id: str, user=Depends(get_current_user)):
    document = own_document(doc_id, user["id"])
    pages = (
        supabase.table("document_pages")
        .select("page_number,text")
        .eq("document_id", doc_id)
        .order("page_number")
        .execute()
        .data
    )
    return {"document": document, "pages": pages}


@router.delete("/{doc_id}")
def delete_document(doc_id: str, user=Depends(get_current_user)):
    document = own_document(doc_id, user["id"])
    if document.get("source_type") not in ("youtube", "images"):
        supabase.storage.from_(BUCKET).remove([document["storage_path"]])
    supabase.table("documents").delete().eq("id", doc_id).execute()
    return {"deleted": doc_id}
