import io
import math
import os
import uuid
import zipfile
from typing import Optional

import fitz  # PyMuPDF
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.config import PLAN_LIMITS
from app.routers.chat import ai_usage, build_style_instruction
from app.routers.documents import get_plan, own_document
from app.routers.quizzes import clean_questions, parse_json
from app.security import read_limited_upload, require_owned_row, sanitize_filename, verify_magic_bytes
from app.services.ai import AIUnavailable, generate_answer, generate_json, generate_vision_json
from app.services.indexing import index_document
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["past-papers"])

MAX_CONTEXT_CHARS = 60_000
MAX_PACK_ITEMS = 30
MAX_PACK_TOTAL_BYTES = 40 * 1024 * 1024  # 40 MB safety cap
MAX_ZIP_MEMBERS = 60
MAX_ZIP_MEMBER_BYTES = 15 * 1024 * 1024
VISION_BATCH_SIZE = 5

IMAGE_MIME_BY_EXT = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

ALLOWED_QTYPES = ("mcq", "short", "long", "numerical", "other")
ALLOWED_DIFFICULTIES = ("easy", "medium", "hard")

OCR_SYSTEM = """You are RecallAI, an exam paper transcriber.
Read every past exam paper image carefully and transcribe all visible text faithfully: paper title/year if shown, section headers, question numbers, full question text, sub-parts (a, b, c), and marks in brackets.
Return ONLY valid JSON in this exact shape:
{"pages": [{"index": 1, "text": "transcribed text of image 1"}]}
Keep the exact order of images (1, 2, ...). Do not invent text that is not visible."""

ANALYZE_SYSTEM = """You are RecallAI, a past-paper analyzer.
Read the uploaded past exam paper text and extract EVERY exam question (including sub-parts if they test distinct topics or carry separate marks).
Return ONLY valid JSON in this exact shape:
{
  "questions": [
    {
      "number": "Q1(a)",
      "marks": 10,
      "type": "mcq|short|long|numerical|other",
      "command_word": "explain",
      "topic": "Normalization",
      "difficulty": "easy|medium|hard",
      "question_summary": "Short one-line summary of what the question asks"
    }
  ]
}
Rules:
- "marks" is a number (e.g. 5 or 10) or null if marks are not stated.
- "type" must be one of: mcq, short, long, numerical, other.
- "command_word" is a single lowercase verb/phrase like define, explain, compare, calculate, design, list, prove, analyze, implement, describe, differentiate.
- "topic" is a concise canonical label of 1 to 4 words. Use the EXACT same topic label when multiple questions cover the same topic so frequencies aggregate accurately!
- "difficulty" must be one of: easy, medium, hard.
- Do not add commentary outside the JSON."""

PRIORITY_NOTES_SYSTEM = """You are RecallAI, an expert exam-preparation tutor.
You are given a priority-ranked topic breakdown and sample questions extracted from the student's past exam papers.
Write structured, high-impact **priority-wise study notes** ordered from **Priority #1 (highest weightage — study first!)** down to the lowest-weightage topics.
For EVERY topic (give deeper coverage to High Priority topics, concise coverage to Medium/Low):
- State its priority badge (High / Medium / Low Priority) and why it matters based on past-paper weightage.
- Explain the core concept clearly using your general subject knowledge (do NOT say "not in document" — teach the topic completely!).
- Include at least one **concrete, easy-to-understand example** (or worked numerical/code example where relevant).
- Highlight key definitions/formulas/differences and how past papers ask it (command words + quick exam tips).
{style}
Format cleanly in Markdown with clear headings (## and ###) and bullet points."""

TUTOR_SYSTEM = """You are RecallAI, an expert exam-prep AI tutor helping a student master topics from their past exam papers.
Use your general subject knowledge to teach clearly and thoroughly.
Rules:
- Always explain with at least one concrete, relatable example (or step-by-step worked solution if it is a calculation/design problem).
- Relate your explanation to how the topic is tested in exams (command words, structure of a full-marks answer, common mistakes to avoid).
- {style}
- Format cleanly in Markdown."""

EXAM_PRACTICE_SYSTEM = """You are RecallAI, a university exam paper author.
Based on the analyzed past exam paper's EXACT question style, types, marks, command words, and topic weightage, write __COUNT__ ORIGINAL exam-style practice questions (DO NOT copy past-paper questions word for word — create fresh, realistic problems of the same rigor and format).
CRITICAL FORMAT RULE:
- Match the real exam format shown in the past paper's type breakdown! If the past paper is subjective/analytical/numerical (like DAA, OS, DB, Algorithms, Math — with long, short, derivation, algorithm-design, proof, or numerical questions), write ONLY subjective/analytical/numerical exam questions — DO NOT turn them into MCQs!
- Only include MCQs if the past paper itself had MCQs.
- Allocate more questions to High Priority topics.
- For EVERY question include:
  - "number": e.g. "Q1", "Q2"
  - "topic": matching topic name
  - "priority": "high" | "medium" | "low"
  - "type": "long" | "short" | "numerical" | "mcq" | "other"
  - "command_word": e.g. "prove", "design", "solve", "compare", "explain", "analyze"
  - "marks": realistic integer marks (e.g. 5, 10, 15)
  - "difficulty": "easy" | "medium" | "hard"
  - "question": full, clear, exam-ready question statement (include concrete numbers, arrays, graphs, or scenarios when appropriate!)
  - "model_solution": clear step-by-step worked solution or complete model answer (with a concrete example/walkthrough where helpful)
  - "key_points": list of 2 to 4 short bullet points a grader looks for to award full marks
__STYLE__
Return ONLY valid JSON in this exact shape:
{"title": "short practice paper title", "questions": [ ... ]}"""

PRACTICE_SYSTEM = """You are RecallAI, an exam-prep question writer.
Based on the past-paper topic weightage, command words, and difficulty distribution provided, write __COUNT__ ORIGINAL practice questions (DO NOT copy the past-paper questions word for word — create fresh scenarios and new wording testing the same high-priority concepts).
Mix these types:
- mcq: multiple choice with exactly 4 options (prefer scenario-based questions)
- true_false: a clear true/false statement
- fill_blank: a sentence with the missing key term written as ____
Return ONLY valid JSON in exactly this shape:
{"title": "short practice set title", "questions": [
  {"type": "mcq", "question": "...", "options": ["...", "...", "...", "..."], "answer_index": 0, "explanation": "...", "page": 1, "topic": "Topic Name"},
  {"type": "true_false", "question": "...", "answer": "True", "explanation": "...", "page": 1, "topic": "Topic Name"},
  {"type": "fill_blank", "question": "The ____ ...", "answer": "...", "explanation": "...", "page": 1, "topic": "Topic Name"}
]}
Allocate more questions to High Priority topics. Explanations should be 1-2 clear sentences."""


class PriorityNotesRequest(BaseModel):
    language: str = "english"
    style: str = "exam"


class TutorRequest(BaseModel):
    question: str = Field(min_length=2, max_length=4000)
    topic: Optional[str] = None
    language: str = "english"
    style: str = "example"


class PracticeRequest(BaseModel):
    count: int = Field(default=6, ge=3, le=15)
    mode: str = "exam_style"  # "exam_style" (matches past paper format) or "interactive_quiz"
    language: str = "english"


def _check_ai_limit(user_id: str, needed: int = 1) -> tuple[str, dict]:
    plan = get_plan(user_id)
    used = ai_usage(user_id, plan)
    if used["ai_used"] + needed > used["ai_limit"]:
        remaining = max(0, used["ai_limit"] - used["ai_used"])
        raise HTTPException(
            status_code=403,
            detail=(
                f"This needs {needed} AI request(s), but you have {remaining} left on the {plan} plan "
                f"({used['ai_used']}/{used['ai_limit']} used this month). Upgrade to do more."
            ),
        )
    return plan, used


def _own_analysis(analysis_id: str, user_id: str) -> dict:
    return require_owned_row("paper_analyses", analysis_id, user_id, "Past-paper analysis")


def clean_paper_questions(items) -> list[dict]:
    cleaned = []
    if not isinstance(items, list):
        return cleaned
    for idx, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            continue
        topic = str(item.get("topic") or "").strip()[:80]
        if not topic:
            continue
        number = str(item.get("number") or f"Q{idx}").strip()[:30]
        raw_marks = item.get("marks")
        marks = None
        if isinstance(raw_marks, (int, float)) and not isinstance(raw_marks, bool) and raw_marks >= 0:
            marks = round(float(raw_marks), 1)
            if marks.is_integer():
                marks = int(marks)
        elif isinstance(raw_marks, str):
            try:
                parsed = float(raw_marks.strip())
                if parsed >= 0:
                    marks = int(parsed) if parsed.is_integer() else round(parsed, 1)
            except ValueError:
                marks = None

        qtype = str(item.get("type") or "other").strip().lower()
        if qtype not in ALLOWED_QTYPES:
            qtype = "other"

        difficulty = str(item.get("difficulty") or "medium").strip().lower()
        if difficulty not in ALLOWED_DIFFICULTIES:
            difficulty = "medium"

        command_word = str(item.get("command_word") or "explain").strip().lower()[:40] or "explain"
        summary = str(item.get("question_summary") or "").strip()[:240]

        cleaned.append(
            {
                "number": number,
                "marks": marks,
                "type": qtype,
                "command_word": command_word,
                "topic": topic,
                "difficulty": difficulty,
                "question_summary": summary,
            }
        )
    return cleaned


def compute_paper_stats(questions: list[dict]) -> dict:
    total_questions = len(questions)
    marks_values = [q["marks"] for q in questions if isinstance(q.get("marks"), (int, float))]
    total_marks = round(sum(marks_values), 1)
    if float(total_marks).is_integer():
        total_marks = int(total_marks)
    average_marks = round(sum(marks_values) / len(marks_values), 1) if marks_values else None

    topic_map: dict[str, dict] = {}
    command_counts: dict[str, int] = {}
    difficulty_split = {"easy": 0, "medium": 0, "hard": 0}
    type_split = {k: 0 for k in ALLOWED_QTYPES}

    for q in questions:
        key = q["topic"].strip().lower()
        entry = topic_map.setdefault(
            key,
            {
                "topic": q["topic"].strip(),
                "count": 0,
                "marks": 0.0,
                "command_words": {},
                "sample_questions": [],
            },
        )
        entry["count"] += 1
        if isinstance(q.get("marks"), (int, float)):
            entry["marks"] += float(q["marks"])
        cw = q.get("command_word") or "explain"
        entry["command_words"][cw] = entry["command_words"].get(cw, 0) + 1
        if q.get("question_summary") and len(entry["sample_questions"]) < 4:
            entry["sample_questions"].append(q["question_summary"])

        command_counts[cw] = command_counts.get(cw, 0) + 1
        diff = q.get("difficulty", "medium")
        if diff in difficulty_split:
            difficulty_split[diff] += 1
        qt = q.get("type", "other")
        if qt in type_split:
            type_split[qt] += 1

    # Compute raw priority score (60% marks share + 40% frequency share when marks exist, else 100% frequency)
    scored = []
    for entry in topic_map.values():
        freq_share = entry["count"] / total_questions if total_questions else 0.0
        if total_marks > 0:
            marks_share = entry["marks"] / total_marks
            raw_score = 0.6 * marks_share + 0.4 * freq_share
        else:
            raw_score = freq_share
        entry["_score"] = raw_score
        scored.append(entry)

    scored.sort(key=lambda e: (-e["_score"], -e["count"], -e["marks"], e["topic"].lower()))
    score_sum = sum(e["_score"] for e in scored) or 1.0

    topics = []
    cumulative = 0.0
    for rank, entry in enumerate(scored, start=1):
        weight_pct = round(100.0 * entry["_score"] / score_sum, 1)
        if rank == 1 or (cumulative < 45.0 and weight_pct >= 12.0) or weight_pct >= 22.0:
            priority = "high"
        elif cumulative < 80.0 and weight_pct >= 7.0:
            priority = "medium"
        else:
            priority = "low"
        cumulative += weight_pct

        top_cws = [
            word for word, _ in sorted(entry["command_words"].items(), key=lambda kv: (-kv[1], kv[0]))[:4]
        ]
        topic_marks = int(entry["marks"]) if float(entry["marks"]).is_integer() else round(entry["marks"], 1)
        topics.append(
            {
                "rank": rank,
                "topic": entry["topic"],
                "count": entry["count"],
                "marks": topic_marks,
                "weight_percent": weight_pct,
                "priority": priority,
                "command_words": top_cws,
                "sample_questions": entry["sample_questions"],
            }
        )

    command_words = [
        {"word": w, "count": c}
        for w, c in sorted(command_counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]

    return {
        "total_questions": total_questions,
        "total_marks": total_marks,
        "average_marks": average_marks,
        "topics": topics,
        "command_words": command_words,
        "difficulty_split": difficulty_split,
        "type_split": type_split,
    }


def _collect_pack_items(files: list[UploadFile]):
    """Unpack uploaded images, PDFs, and ZIP archives into text pages and image OCR items."""
    items = []  # list of dicts: {label, kind: 'text'|'image', text?, bytes?, mime?}
    total_bytes = 0
    files_processed = []

    def add_pdf(label: str, raw_bytes: bytes):
        nonlocal total_bytes
        try:
            pdf = fitz.open(stream=raw_bytes, filetype="pdf")
        except Exception:
            return
        try:
            for i in range(pdf.page_count):
                if len(items) >= MAX_PACK_ITEMS:
                    break
                page = pdf[i]
                text = page.get_text().replace("\x00", "").strip()
                page_label_str = f"{label} (Page {i + 1})"
                if len(text) >= 40:
                    items.append({"label": page_label_str, "kind": "text", "text": text})
                else:
                    # Scanned PDF page -> render to PNG for Gemini Vision
                    pix = page.get_pixmap(dpi=120)
                    png_bytes = pix.tobytes("png")
                    total_bytes += len(png_bytes)
                    if total_bytes <= MAX_PACK_TOTAL_BYTES:
                        items.append(
                            {
                                "label": page_label_str,
                                "kind": "image",
                                "bytes": png_bytes,
                                "mime": "image/png",
                            }
                        )
        finally:
            pdf.close()

    def add_single_file(name: str, raw_bytes: bytes):
        nonlocal total_bytes
        base = sanitize_filename(name, "")
        if not base or base.startswith(".") or "__MACOSX" in name:
            return
        ext = os.path.splitext(base)[1].lower()
        if ext in IMAGE_MIME_BY_EXT:
            if not verify_magic_bytes(raw_bytes, ext):
                return
            if len(items) >= MAX_PACK_ITEMS:
                return
            total_bytes += len(raw_bytes)
            if total_bytes > MAX_PACK_TOTAL_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Uploaded files exceed the 40 MB limit. Please upload a smaller batch.",
                )
            items.append(
                {
                    "label": base,
                    "kind": "image",
                    "bytes": raw_bytes,
                    "mime": IMAGE_MIME_BY_EXT[ext],
                }
            )
            files_processed.append(base)
        elif ext == ".pdf":
            if not verify_magic_bytes(raw_bytes, ".pdf"):
                return
            total_bytes += len(raw_bytes)
            if total_bytes > MAX_PACK_TOTAL_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="Uploaded files exceed the 40 MB limit. Please upload a smaller batch.",
                )
            add_pdf(base, raw_bytes)
            files_processed.append(base)

    for upload in files[:MAX_ZIP_MEMBERS]:
        fname = sanitize_filename(upload.filename or "file")
        raw = read_limited_upload(
            upload.file,
            MAX_PACK_TOTAL_BYTES,
            "Uploaded files exceed the 40 MB limit. Please upload a smaller batch.",
        )
        if not raw:
            continue
        ext = os.path.splitext(fname)[1].lower()
        if ext == ".zip":
            try:
                zf = zipfile.ZipFile(io.BytesIO(raw))
            except Exception:
                raise HTTPException(status_code=400, detail=f"'{fname}' is not a valid ZIP file.")
            with zf:
                members = sorted(
                    [m for m in zf.infolist() if not m.is_dir()],
                    key=lambda m: m.filename.lower(),
                )[:MAX_ZIP_MEMBERS]
                for member in members:
                    if len(items) >= MAX_PACK_ITEMS:
                        break
                    # Read bounded stream to prevent spoofed ZIP header decompression bombs
                    try:
                        with zf.open(member) as mf:
                            inner_bytes = mf.read(MAX_ZIP_MEMBER_BYTES + 1)
                    except RuntimeError:
                        continue
                    if len(inner_bytes) > MAX_ZIP_MEMBER_BYTES:
                        continue
                    add_single_file(member.filename, inner_bytes)
        else:
            add_single_file(fname, raw)

    return items, files_processed


@router.post("/past-papers/upload-pack", status_code=201)
def upload_past_paper_pack(
    background_tasks: BackgroundTasks,
    title: str = Form(default=""),
    files: list[UploadFile] = File(...),
    user=Depends(get_current_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="Please select at least one image, PDF, or ZIP file.")

    # Enforce plan document limit
    plan = get_plan(user["id"])
    doc_limit = PLAN_LIMITS[plan]["max_documents"]
    if doc_limit is not None:
        count = (
            supabase.table("documents")
            .select("id", count="exact")
            .eq("user_id", user["id"])
            .execute()
            .count
        )
        if count >= doc_limit:
            raise HTTPException(
                status_code=403,
                detail=f"The {plan} plan allows {doc_limit} documents. Upgrade to add more.",
            )

    items, files_processed = _collect_pack_items(files)
    if not items:
        raise HTTPException(
            status_code=400,
            detail="No supported past-paper images (.jpg, .png, .webp) or PDFs were found in your upload.",
        )

    image_items = [it for it in items if it["kind"] == "image"]
    batches_needed = math.ceil(len(image_items) / VISION_BATCH_SIZE) if image_items else 0
    _, used = _check_ai_limit(user["id"], needed=max(0, batches_needed))

    # Transcribe image pages in batches of up to 5 with Gemini Vision
    ai_calls = 0
    for start in range(0, len(image_items), VISION_BATCH_SIZE):
        batch = image_items[start : start + VISION_BATCH_SIZE]
        prompt_lines = [
            f"Transcribe these {len(batch)} past exam paper image(s) in order:",
            *[f"- Image {i + 1}: {it['label']}" for i, it in enumerate(batch)],
        ]
        try:
            raw_json = generate_vision_json(
                OCR_SYSTEM,
                "\n".join(prompt_lines),
                [(it["bytes"], it["mime"]) for it in batch],
            )
            data = parse_json(raw_json)
            raw_pages = data.get("pages") if isinstance(data, dict) else data
            text_by_idx = {}
            if isinstance(raw_pages, list):
                for p_i, p in enumerate(raw_pages, start=1):
                    if isinstance(p, dict):
                        idx = p.get("index") if isinstance(p.get("index"), int) else p_i
                        text_by_idx[idx] = str(p.get("text") or "").strip()
            for i, it in enumerate(batch, start=1):
                it["text"] = text_by_idx.get(i, "")
        except HTTPException:
            raise
        except AIUnavailable as error:
            raise HTTPException(status_code=503, detail=str(error))
        except Exception as error:
            print(f"Past-paper vision OCR failed: {error!r}")
            raise HTTPException(
                status_code=502,
                detail="Could not read text from the uploaded past-paper images. Please try clearer photos or a smaller batch.",
            )
        supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_paper_ocr"}).execute()
        ai_calls += 1

    pages = []
    for it in items:
        body_text = (it.get("text") or "").replace("\x00", "").strip()
        if body_text:
            pages.append(f"[Past Paper: {it['label']}]\n{body_text}")

    if not pages or sum(len(p) for p in pages) < 40:
        raise HTTPException(
            status_code=422,
            detail="Could not find readable exam questions in the uploaded files.",
        )

    clean_title = title.strip()[:120]
    if not clean_title:
        first_name = os.path.splitext(os.path.basename(files[0].filename or "Past Papers"))[0]
        clean_title = f"{first_name} (Past Papers)"[:120]

    pack_id = uuid.uuid4().hex[:12]
    source_type = "images" if image_items else "pdf"
    document = None
    try:
        document = (
            supabase.table("documents")
            .insert(
                {
                    "user_id": user["id"],
                    "title": clean_title,
                    "filename": f"past-paper-{pack_id}",
                    "storage_path": f"past-papers/{user['id']}/{pack_id}",
                    "page_count": len(pages),
                    "status": "processing",
                    "source_type": source_type,
                    "doc_kind": "past_paper",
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
    except HTTPException:
        raise
    except Exception as error:
        print(f"Could not save past-paper pack: {error!r}")
        if document:
            try:
                supabase.table("documents").delete().eq("id", document["id"]).execute()
            except Exception:
                pass
        raise HTTPException(status_code=500, detail="Could not save the past-paper pack.")

    background_tasks.add_task(index_document, document["id"], user["id"])
    return {
        "document": document,
        "pages_extracted": len(pages),
        "files_processed": len(files_processed),
        "ai_requests_used": ai_calls,
        "ai_used": used["ai_used"] + ai_calls,
        "ai_limit": used["ai_limit"],
    }


@router.post("/documents/{doc_id}/paper-analysis", status_code=201)
def analyze_paper(doc_id: str, user=Depends(get_current_user)):
    document = own_document(doc_id, user["id"])
    _, used = _check_ai_limit(user["id"], needed=1)

    pages = (
        supabase.table("document_pages")
        .select("page_number,text")
        .eq("document_id", doc_id)
        .order("page_number")
        .execute()
        .data
    )
    parts, total = [], 0
    for page in pages:
        text = (page["text"] or "").strip()
        if not text:
            continue
        block = f"Page {page['page_number']}:\n{text}"
        if total + len(block) > MAX_CONTEXT_CHARS:
            remaining = MAX_CONTEXT_CHARS - total
            if remaining > 500:
                parts.append(block[:remaining])
            break
        parts.append(block)
        total += len(block)

    if not parts:
        raise HTTPException(
            status_code=422,
            detail="No readable text found in this paper. Upload a text-based PDF or use Past Paper photo upload.",
        )

    try:
        raw = generate_json(ANALYZE_SYSTEM, "Past exam paper text:\n\n" + "\n\n".join(parts))
        data = parse_json(raw)
        raw_questions = data.get("questions") if isinstance(data, dict) else data
        questions = clean_paper_questions(raw_questions)
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Paper analysis failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="The AI could not analyze this past paper. Please try again.",
        )

    if not questions:
        raise HTTPException(
            status_code=422,
            detail="No exam questions could be identified in this document. Make sure it contains past paper questions.",
        )

    stats = compute_paper_stats(questions)
    content = {
        "document_title": document["title"],
        "questions": questions,
        "stats": stats,
        "priority_notes": None,
        "notes_language": None,
        "notes_style": None,
    }

    if document.get("doc_kind") != "past_paper":
        try:
            supabase.table("documents").update({"doc_kind": "past_paper"}).eq("id", doc_id).execute()
        except Exception:
            pass

    row = (
        supabase.table("paper_analyses")
        .insert({"user_id": user["id"], "document_id": doc_id, "content": content})
        .execute()
        .data[0]
    )
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_paper_analysis"}).execute()
    return {
        "analysis": row,
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.get("/documents/{doc_id}/paper-analysis")
def get_paper_analysis(doc_id: str, user=Depends(get_current_user)):
    own_document(doc_id, user["id"])
    rows = (
        supabase.table("paper_analyses")
        .select("*")
        .eq("document_id", doc_id)
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .limit(1)
        .execute()
        .data
    )
    return {"analysis": rows[0] if rows else None}


@router.post("/paper-analyses/{analysis_id}/priority-notes")
def generate_priority_notes(
    analysis_id: str, body: PriorityNotesRequest, user=Depends(get_current_user)
):
    analysis = _own_analysis(analysis_id, user["id"])
    _, used = _check_ai_limit(user["id"], needed=1)

    content = analysis.get("content") or {}
    stats = content.get("stats") or {}
    topics = stats.get("topics") or []
    if not topics:
        raise HTTPException(status_code=400, detail="This analysis has no topics to build notes from.")

    lines = [
        f"Subject / Paper Pack: {content.get('document_title', 'Past Paper')}",
        f"Total analyzed questions: {stats.get('total_questions', 0)}",
        "",
        "Priority-ranked topics (highest weightage first — cover in this exact order):",
    ]
    for t in topics[:15]:
        samples = "; ".join(t.get("sample_questions") or [])
        cws = ", ".join(t.get("command_words") or [])
        marks_str = f", {t['marks']} marks" if t.get("marks") else ""
        lines.append(
            f"#{t['rank']} [{t['priority'].upper()} PRIORITY — {t['weight_percent']}% weightage, "
            f"{t['count']} question(s){marks_str}] Topic: {t['topic']}"
            + (f" | Command words: {cws}" if cws else "")
            + (f" | Sample questions: {samples}" if samples else "")
        )

    style_instruction, is_roman_urdu = build_style_instruction(body.style, body.language)
    system = PRIORITY_NOTES_SYSTEM.format(style=style_instruction)
    reminder = (
        "\n\nReminder: Write the full priority-wise study notes and examples in Roman Urdu "
        "(Urdu written in English letters, keeping technical terms in English)."
        if is_roman_urdu
        else ""
    )

    try:
        notes = generate_answer(system, "\n".join(lines) + reminder)
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Priority notes generation failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="Could not generate priority study notes right now. Please try again.",
        )

    if not notes:
        raise HTTPException(status_code=502, detail="The AI returned empty notes. Please try again.")

    updated_content = {
        **content,
        "priority_notes": notes,
        "notes_language": "roman_urdu" if is_roman_urdu else "english",
        "notes_style": body.style,
    }
    supabase.table("paper_analyses").update({"content": updated_content}).eq("id", analysis_id).eq(
        "user_id", user["id"]
    ).execute()
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_paper_notes"}).execute()
    return {
        "notes": notes,
        "language": updated_content["notes_language"],
        "style": body.style,
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.post("/paper-analyses/{analysis_id}/tutor")
def ask_paper_tutor(analysis_id: str, body: TutorRequest, user=Depends(get_current_user)):
    analysis = _own_analysis(analysis_id, user["id"])
    _, used = _check_ai_limit(user["id"], needed=1)

    content = analysis.get("content") or {}
    stats = content.get("stats") or {}
    topics = stats.get("topics") or []
    topic_overview = ", ".join(
        f"{t['topic']} ({t['priority']} priority, {t['weight_percent']}%)" for t in topics[:10]
    )

    focus_samples = []
    if body.topic:
        for t in topics:
            if t["topic"].lower() == body.topic.strip().lower():
                focus_samples = t.get("sample_questions") or []
                break

    style_instruction, is_roman_urdu = build_style_instruction(body.style, body.language)
    system = TUTOR_SYSTEM.format(style=style_instruction)

    prompt_parts = [
        f"Past Paper Pack: {content.get('document_title', 'Past Paper')}",
        f"Analyzed Topics: {topic_overview}" if topic_overview else "",
        f"Selected Topic Focus: {body.topic}" if body.topic else "",
        ("Past Paper Questions on this topic: " + " | ".join(focus_samples)) if focus_samples else "",
        f"\nStudent Question: {body.question}",
    ]
    if is_roman_urdu:
        prompt_parts.append(
            "Reminder: Write the entire explanation and examples in Roman Urdu (Urdu using English letters, keeping technical terms in English)."
        )

    try:
        answer = generate_answer(system, "\n".join(p for p in prompt_parts if p))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Past-paper tutor failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="The AI tutor did not respond. Please try again in a moment."
        )

    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_paper_tutor"}).execute()
    return {
        "answer": answer,
        "is_general_ai": True,
        "language": "roman_urdu" if is_roman_urdu else "english",
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


def clean_exam_practice_questions(items) -> list[dict]:
    cleaned = []
    if not isinstance(items, list):
        return cleaned
    for idx, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            continue
        question = str(item.get("question") or "").strip()
        if not question:
            continue
        qtype = str(item.get("type") or "long").strip().lower()
        if qtype not in ALLOWED_QTYPES:
            qtype = "long"
        difficulty = str(item.get("difficulty") or "medium").strip().lower()
        if difficulty not in ALLOWED_DIFFICULTIES:
            difficulty = "medium"
        priority = str(item.get("priority") or "medium").strip().lower()
        if priority not in ("high", "medium", "low"):
            priority = "medium"
        raw_marks = item.get("marks")
        marks = int(raw_marks) if isinstance(raw_marks, (int, float)) and not isinstance(raw_marks, bool) and raw_marks > 0 else 10
        raw_kp = item.get("key_points")
        key_points = [str(k).strip() for k in raw_kp if str(k).strip()][:5] if isinstance(raw_kp, list) else []
        cleaned.append(
            {
                "number": str(item.get("number") or f"Q{idx}").strip()[:20],
                "topic": str(item.get("topic") or "General").strip()[:80],
                "priority": priority,
                "type": qtype,
                "command_word": str(item.get("command_word") or "explain").strip().lower()[:40],
                "marks": marks,
                "difficulty": difficulty,
                "question": question,
                "model_solution": str(item.get("model_solution") or "").strip(),
                "key_points": key_points,
            }
        )
    return cleaned


@router.post("/paper-analyses/{analysis_id}/practice", status_code=201)
def generate_practice_set(
    analysis_id: str, body: PracticeRequest, user=Depends(get_current_user)
):
    analysis = _own_analysis(analysis_id, user["id"])
    document = own_document(analysis["document_id"], user["id"])
    _, used = _check_ai_limit(user["id"], needed=1)

    content = analysis.get("content") or {}
    stats = content.get("stats") or {}
    topics = stats.get("topics") or []
    questions_ref = content.get("questions") or []
    if not topics:
        raise HTTPException(status_code=400, detail="Analyze a past paper before creating practice questions.")

    brief = [
        f"Past paper pack: {document['title']}",
        f"Question type distribution in the real past paper: {stats.get('type_split', {})}",
        f"Difficulty split: {stats.get('difficulty_split', {})}",
        f"Average marks per question: {stats.get('average_marks') or 10}",
        "Topics ranked by priority (allocate more questions to High Priority topics):",
    ]
    for t in topics[:12]:
        cws = ", ".join(t.get("command_words") or [])
        brief.append(
            f"- #{t['rank']} {t['topic']} ({t['priority']} priority, {t['weight_percent']}% weightage, {t.get('marks', 0)} marks, command words: {cws})"
        )
    if questions_ref:
        brief.append("\nStyle reference from uploaded past paper (DO NOT copy — write original questions of the SAME exam style):")
        for q in questions_ref[:15]:
            brief.append(
                f"- [{q['number']} | {q['type']} | {q.get('marks') or '?'} marks | {q['topic']} | {q['command_word']}] "
                f"{q.get('question_summary') or q['command_word']}"
            )

    if body.mode != "interactive_quiz":
        style_instruction, is_roman_urdu = build_style_instruction("exam", body.language)
        system = EXAM_PRACTICE_SYSTEM.replace("__COUNT__", str(body.count)).replace(
            "__STYLE__", style_instruction
        )
        reminder = (
            "\n\nReminder: Write the explanations and model solutions in Roman Urdu (Urdu using English letters, keeping technical terms and formulas in English)."
            if is_roman_urdu
            else ""
        )
        try:
            data = parse_json(generate_json(system, "\n".join(brief) + reminder))
            if isinstance(data, list):
                data = {"questions": data}
            exam_questions = clean_exam_practice_questions(data.get("questions"))
        except HTTPException:
            raise
        except AIUnavailable as error:
            raise HTTPException(status_code=503, detail=str(error))
        except Exception as error:
            print(f"Exam-style practice generation failed: {error!r}")
            raise HTTPException(
                status_code=502, detail="Could not generate exam-style practice questions. Please try again."
            )

        if not exam_questions:
            raise HTTPException(
                status_code=502, detail="The AI returned no valid practice questions. Please try again."
            )

        practice_paper = {
            "title": str(data.get("title") or f"{document['title']} — Practice Exam").strip()[:120],
            "language": "roman_urdu" if is_roman_urdu else "english",
            "total_marks": sum(q["marks"] for q in exam_questions),
            "questions": exam_questions,
        }
        updated_content = {**content, "practice_paper": practice_paper}
        supabase.table("paper_analyses").update({"content": updated_content}).eq("id", analysis_id).eq(
            "user_id", user["id"]
        ).execute()
        supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_quiz"}).execute()
        return {
            "mode": "exam_style",
            "practice_paper": practice_paper,
            "ai_used": used["ai_used"] + 1,
            "ai_limit": used["ai_limit"],
        }

    system = PRACTICE_SYSTEM.replace("__COUNT__", str(body.count))
    try:
        data = parse_json(generate_json(system, "\n".join(brief)))
        if isinstance(data, list):
            data = {"questions": data}
        max_page = max(1, document.get("page_count") or 1)
        cleaned = clean_questions(data.get("questions"), 1, max_page)
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Practice set generation failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="Could not generate original practice questions. Please try again."
        )

    if len(cleaned) < 3:
        raise HTTPException(
            status_code=502, detail="The AI returned too few valid practice questions. Please try again."
        )

    title = str(data.get("title") or f"{document['title']} practice").strip()[:100]
    quiz = (
        supabase.table("quizzes")
        .insert(
            {
                "user_id": user["id"],
                "document_id": document["id"],
                "title": title,
                "difficulty": "medium",
                "num_questions": len(cleaned),
                "page_from": 1,
                "page_to": max(1, document.get("page_count") or 1),
            }
        )
        .execute()
        .data[0]
    )
    rows = [
        {**q, "quiz_id": quiz["id"], "user_id": user["id"], "position": i}
        for i, q in enumerate(cleaned, start=1)
    ]
    try:
        supabase.table("quiz_questions").insert(rows).execute()
    except Exception as error:
        print(f"Could not save practice questions: {error!r}")
        supabase.table("quizzes").delete().eq("id", quiz["id"]).execute()
        raise HTTPException(status_code=500, detail="Could not save the practice quiz.")

    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_quiz"}).execute()
    return {
        "mode": "interactive_quiz",
        "id": quiz["id"],
        "title": title,
        "num_questions": len(cleaned),
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.get("/paper-trends")
def paper_trends(user=Depends(get_current_user)):
    rows = (
        supabase.table("paper_analyses")
        .select("id,document_id,content,created_at")
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .execute()
        .data
    )
    # Keep latest analysis per document
    latest_by_doc = {}
    for row in rows:
        doc_id = row["document_id"]
        if doc_id not in latest_by_doc:
            latest_by_doc[doc_id] = row

    all_questions = []
    for row in latest_by_doc.values():
        qs = (row.get("content") or {}).get("questions") or []
        all_questions.extend(qs)

    stats = compute_paper_stats(all_questions) if all_questions else None
    return {
        "analyzed_papers": len(latest_by_doc),
        "stats": stats,
    }
