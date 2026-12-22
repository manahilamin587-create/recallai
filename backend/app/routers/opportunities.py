import re
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.routers.chat import ai_usage, build_style_instruction
from app.routers.diagrams import clean_mermaid_code
from app.routers.documents import get_plan
from app.routers.quizzes import parse_json
from app.security import require_owned_row
from app.services.ai import AIUnavailable, generate_json
from app.supabase_client import supabase

router = APIRouter(prefix="/api/opportunities", tags=["opportunities"])

UNIVERSITIES_SYSTEM = """You are RecallAI, an international academic advisor helping a university student find real, well-known international universities, semester exchange programs, summer research fellowships, and scholarship programs that fit what they are currently studying.
Rules:
- Recommend 6 to 8 real, well-established international universities or official exchange/scholarship programs (such as Global UGRAD, Erasmus+, DAAD RISE, Turkiye Burslari / Mevlana, GKS, Mitacs Globalink, Chevening, Fulbright, ETH/CERN summer fellowships, or top universities matching the chosen countries).
- Do NOT fabricate exact upcoming calendar dates if unsure — give typical application season/months (e.g. "Usually Sep–Nov each year") and tell the student to verify current deadlines on the official portal.
- Connect EVERY recommendation directly to the student's actual studied subjects and skills.
Return ONLY valid JSON in this exact shape:
{
  "summary": "Short 1-2 sentence overview of strong international pathways for this student.",
  "recommendations": [
    {
      "name": "University or Exchange Program Name",
      "country": "Country or Region",
      "program_type": "Semester Exchange | Summer Research | Scholarship | Degree Program",
      "match_reason": "Why it fits the student's studied subjects (1-2 sentences)",
      "requirements": ["CGPA / academic requirement", "IELTS/TOEFL or English proof", "SOP / recommendation letters"],
      "typical_window": "e.g. Oct – Jan (verify on official site)",
      "funding": "e.g. Fully Funded / Partial / Tuition Waiver",
      "search_query": "official portal search query to verify live deadline"
    }
  ]
}"""

INTERNSHIPS_SYSTEM = """You are RecallAI, a career advisor helping a university student discover realistic internships, graduate trainee (MTO) programs, and entry-level tech/industry roles in their chosen country and cities (including multi-city searches in Pakistan such as Lahore, Islamabad, Karachi, Faisalabad, Multan, Peshawar, or Remote/Global).
Rules:
- Recommend 6 to 8 real, well-known companies, established internship tracks, or national/industry trainee programs operating in the exact requested cities and country that genuinely hire students from the student's field of study.
- Be honest: these are real organizations and recurring programs to target and apply to on their official careers pages (not live scraped job postings).
- Map each recommendation directly to the student's studied subjects and list the exact technical concepts & skills interviewers test.
Return ONLY valid JSON in this exact shape:
{
  "summary": "Short 1-2 sentence overview of the internship & hiring landscape in the chosen cities.",
  "opportunities": [
    {
      "company": "Company or Program Name",
      "role": "e.g. Software Engineering Summer Intern / Graduate Trainee Engineer",
      "city": "City name (e.g. Lahore / Islamabad / Remote)",
      "country": "Country name",
      "opportunity_type": "Internship | Graduate Program | Junior Role | Fellowship",
      "match_reason": "How it aligns with what the student is studying",
      "skills_asked": ["Skill 1", "Skill 2", "Skill 3", "Skill 4"],
      "hiring_season": "e.g. Mar–May for Summer Internships (check official careers page)",
      "search_query": "Company official careers internship apply search query"
    }
  ]
}"""

PREP_SYSTEM = """You are RecallAI, a senior technical interviewer and international scholarship/exchange mentor.
Build a comprehensive, realistic preparation guide for the student's target opportunity (an international university/exchange program OR an industry internship/job program).

CRITICAL RULES:
- DO NOT restrict your concepts or questions to the student's uploaded study files! Cover the FULL real-world scope of what this specific company, role, or international exchange/scholarship program actually tests (broad conceptual fundamentals of the field, general knowledge / analytical aptitude / English / current affairs where applicable, AND behavioral/panel questions).
- Estimate the typical screening/interview breakdown percentages (technical_percent + general_knowledge_percent + behavioral_percent MUST sum to 100) tailored realistically to this specific target:
  - For tech internships/jobs (e.g. Software Engineering): typically higher Technical (OOP, DSA, DB, OS, Web/APIs, System basics) + Analytical/Aptitude/GK + Behavioral/HR.
  - For international exchange/scholarships (e.g. Global UGRAD, Erasmus+, DAAD): typically balanced Academic/Field Concepts + General Knowledge / Cultural Awareness / English & Current Affairs + Leadership / Motivation / Panel.

Return ONLY valid JSON in this exact shape:
{
  "title": "Preparation Guide: <Target Program or Role>",
  "overview": "2-3 sentence strategic roadmap.",
  "test_breakdown": {
    "technical_percent": 55,
    "general_knowledge_percent": 25,
    "behavioral_percent": 20,
    "pattern_summary": "1-2 sentences describing the typical screening stages (e.g. written aptitude/GK + technical round + panel interview)."
  },
  "most_tested_topics": [
    {
      "topic": "Topic Name (e.g. OOP & Design Principles, SQL & Normalization, Analytical Reasoning & GK)",
      "weight_percent": 24,
      "category": "Technical|General Knowledge|Behavioral",
      "why_common": "Short 1-sentence reason why this topic appears most often"
    }
  ],
  "key_concepts": [
    {
      "concept": "Broad Real-World Concept Name",
      "category": "Technical|General Knowledge|Behavioral",
      "why_asked": "Why interviewers / selection panels test this",
      "explanation_with_example": "Clear conceptual explanation with a concrete real-world example (3-5 sentences)"
    }
  ],
  "interview_questions": [
    {
      "question": "Realistic overall conceptual, general knowledge/aptitude, or panel question",
      "category": "Technical|General Knowledge|Problem-Solving|Behavioral",
      "strong_answer": "Clear, structured model answer the student can learn from"
    }
  ],
  "project_or_sop_tip": {
    "heading": "Standout Portfolio Project Idea (or SOP / Motivation Letter Blueprint)",
    "details": "Concrete step-by-step guidance for standing out."
  },
  "prep_checklist": [
    "Actionable step 1",
    "Actionable step 2",
    "Actionable step 3",
    "Actionable step 4",
    "Actionable step 5"
  ]
}
Include 5 to 7 most_tested_topics, 5 key_concepts (covering broader field + general concepts, not just uploaded notes), and 7 to 8 interview_questions mixing Technical, General Knowledge, Problem-Solving, and Behavioral questions.
__STYLE__"""


class UniversitiesRequest(BaseModel):
    major: str = Field(default="", max_length=120)
    semester: str = Field(default="", max_length=60)
    countries: list[str] = Field(default_factory=list)
    program_type: str = Field(default="Semester Exchange & Scholarships", max_length=80)
    cgpa: str = Field(default="", max_length=30)
    interests: str = Field(default="", max_length=240)


class InternshipsRequest(BaseModel):
    major: str = Field(default="", max_length=120)
    semester: str = Field(default="", max_length=60)
    country: str = Field(default="Pakistan", max_length=80)
    cities: list[str] = Field(default_factory=list)
    opportunity_type: str = Field(default="Internship & Graduate Trainee", max_length=80)
    interests: str = Field(default="", max_length=240)


class CareerPrepRequest(BaseModel):
    target_name: str = Field(min_length=2, max_length=180)
    target_kind: Literal["university", "internship"] = "internship"
    role_or_program: str = Field(default="", max_length=160)
    country_city: str = Field(default="", max_length=120)
    major: str = Field(default="", max_length=120)
    language: str = "english"


class TopicSubtopicsRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=160)
    target_name: str = Field(default="", max_length=180)
    role_or_program: str = Field(default="", max_length=160)
    category: str = Field(default="Technical", max_length=60)
    language: str = "english"


class SubtopicDetailRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=160)
    subtopic: str = Field(min_length=2, max_length=160)
    target_name: str = Field(default="", max_length=180)
    language: str = "english"


SUBTOPICS_SYSTEM = """You are RecallAI, an expert curriculum & interview mentor.
Break down the given study/interview topic into 5 to 6 essential, concrete subtopics that students must master for interviews or exams.
Return ONLY valid JSON in this exact shape:
{
  "topic": "Topic Name",
  "subtopics": [
    {
      "name": "Concise Subtopic Name (2 to 5 words)",
      "summary": "1-sentence overview of what this subtopic covers",
      "importance": "High | Core | Practical"
    }
  ]
}
__STYLE__"""

SUBTOPIC_DETAIL_SYSTEM = """You are RecallAI, a visual technical mentor.
Explain the requested subtopic clearly and provide a valid Mermaid visual diagram (`flowchart TD` or `mindmap`) representing how the concept works visually.

CRITICAL MERMAID RULES:
- Start `mermaid_code` with `flowchart TD` (recommended) or `mindmap`.
- For `flowchart TD`, wrap EVERY node label in double quotes like `A["Concept Root"] --> B["Step or Component"]`. Never put unquoted parentheses, brackets, or colons outside quotes. Include 5 to 8 connected nodes.
- Keep Mermaid labels concise and in English so the diagram renders reliably.

Return ONLY valid JSON in this exact shape:
{
  "subtopic": "Subtopic Name",
  "summary": "Clear 3-4 sentence explanation of how this subtopic works.",
  "key_points": [
    "Key point 1",
    "Key point 2",
    "Key point 3",
    "Key point 4"
  ],
  "example": "Concrete real-world or code/interview example (3-5 sentences).",
  "interview_tip": "What interviewers or examiners specifically look for (1-2 sentences).",
  "visual_kind": "flowchart",
  "mermaid_code": "flowchart TD\\n  A[\\\"Main Concept\\\"] --> B[\\\"Part 1\\\"]",
  "visual_nodes": [
    { "label": "Component or Step 1", "role": "Short 1-sentence visual role" },
    { "label": "Component or Step 2", "role": "Short 1-sentence visual role" },
    { "label": "Component or Step 3", "role": "Short 1-sentence visual role" }
  ]
}
__STYLE__"""


def _check_ai_limit(user_id: str) -> dict:
    plan = get_plan(user_id)
    used = ai_usage(user_id, plan)
    if used["ai_used"] >= used["ai_limit"]:
        raise HTTPException(
            status_code=403,
            detail=f"The {plan} plan allows {used['ai_limit']} AI requests a month. Upgrade to do more.",
        )
    return used


_NOISE_TITLES = {
    "sample",
    "samples",
    "past paper",
    "past papers",
    "sample past paper",
    "sample past papers",
    "document",
    "documents",
    "notes",
    "study notes",
    "untitled",
    "test",
    "quiz",
    "lecture",
    "assignment",
    "slides",
}


def _clean_profile_label(raw: str, max_len: int = 42) -> str:
    text = (raw or "").strip()
    if not text:
        return ""
    # Strip YouTube pipe suffixes ("Title | Channel | Playlist") and lecture prefixes ("Lec-8: ...")
    text = text.split("|", 1)[0].strip()
    text = re.sub(r"^(?:lec(?:ture)?|ch(?:apter)?|unit|module|week)\s*[-_:#]?\s*\d+\s*[:.\-–]?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*\(?\s*with examples?\s*\)?$", "", text, flags=re.IGNORECASE).strip()
    text = re.sub(r"\s+", " ", text).strip(" -–:|")
    if not text or len(text) < 3:
        return ""
    low = text.lower()
    if low in _NOISE_TITLES or low.startswith("sample "):
        return ""
    if len(text) > max_len:
        text = text[: max_len - 1].rsplit(" ", 1)[0].strip() or text[:max_len]
    return text


def _infer_study_profile(user_id: str) -> dict:
    """Detect a concise, clean set of core subjects/topics from RecallAI studies."""
    subjects: list[str] = []
    topics: list[str] = []
    seen_s: set[str] = set()
    seen_t: set[str] = set()

    def add_subject(val: str):
        clean = _clean_profile_label(val)
        if clean and clean.lower() not in seen_s:
            seen_s.add(clean.lower())
            subjects.append(clean)

    def add_topic(val: str):
        clean = _clean_profile_label(val, max_len=36)
        if clean and clean.lower() not in seen_t and clean.lower() not in seen_s and clean.lower() != "general":
            seen_t.add(clean.lower())
            topics.append(clean)

    try:
        docs = (
            supabase.table("documents")
            .select("title")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(10)
            .execute()
            .data
        )
        for d in docs:
            add_subject(d.get("title", ""))
    except Exception:
        pass

    try:
        analyses = (
            supabase.table("paper_analyses")
            .select("content")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(5)
            .execute()
            .data
        )
        for an in analyses:
            for t in ((an.get("content") or {}).get("stats") or {}).get("topics") or []:
                add_topic(t.get("topic", ""))
    except Exception:
        pass

    try:
        qs = (
            supabase.table("quiz_questions")
            .select("topic")
            .eq("user_id", user_id)
            .limit(20)
            .execute()
            .data
        )
        for q in qs:
            add_topic(q.get("topic", ""))
    except Exception:
        pass

    try:
        diags = (
            supabase.table("diagrams")
            .select("title")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(6)
            .execute()
            .data
        )
        for dg in diags:
            add_topic(dg.get("title", ""))
    except Exception:
        pass

    return {
        "subjects": subjects[:4],
        "topics": topics[:5],
    }


def _try_save_opportunity(user_id: str, kind: str, title: str, content: dict) -> Optional[str]:
    try:
        row = (
            supabase.table("opportunity_saves")
            .insert({"user_id": user_id, "kind": kind, "title": title[:140], "content": content})
            .execute()
            .data[0]
        )
        return row["id"]
    except Exception:
        return None


@router.get("/profile")
def get_study_profile(user=Depends(get_current_user)):
    profile = _infer_study_profile(user["id"])
    saved = []
    try:
        saved = (
            supabase.table("opportunity_saves")
            .select("id,kind,title,content,created_at")
            .eq("user_id", user["id"])
            .order("created_at", desc=True)
            .limit(15)
            .execute()
            .data
        )
    except Exception:
        pass
    return {**profile, "saved": saved}


@router.post("/universities")
def recommend_universities(body: UniversitiesRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    profile = _infer_study_profile(user["id"])

    countries = [c.strip() for c in body.countries if c.strip()] or ["USA", "UK", "Germany", "Europe", "Turkey", "Canada"]
    prompt_lines = [
        f"Student major / degree: {body.major.strip() or 'Infer from studied subjects'}",
        f"Current semester / year: {body.semester.strip() or 'Undergraduate student'}",
        f"CGPA (if provided): {body.cgpa.strip() or 'Not specified'}",
        f"Target countries / regions: {', '.join(countries)}",
        f"Desired program type: {body.program_type.strip()}",
        f"Studied documents & courses in RecallAI: {', '.join(profile['subjects']) or 'General university coursework'}",
        f"Top studied topics: {', '.join(profile['topics']) or 'Not specified'}",
        f"Extra student interests: {body.interests.strip() or 'None'}",
        "Student is currently studying in Pakistan and looking for international semester exchange, summer fellowships, or scholarship programs.",
    ]

    try:
        data = parse_json(generate_json(UNIVERSITIES_SYSTEM, "\n".join(prompt_lines)))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"University recommendation failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="Could not generate university recommendations right now. Please try again.",
        )

    raw_recs = data.get("recommendations") if isinstance(data, dict) else []
    recs = []
    for item in raw_recs if isinstance(raw_recs, list) else []:
        if not isinstance(item, dict) or not str(item.get("name") or "").strip():
            continue
        reqs = item.get("requirements")
        recs.append(
            {
                "name": str(item.get("name")).strip()[:140],
                "country": str(item.get("country") or "International").strip()[:80],
                "program_type": str(item.get("program_type") or body.program_type).strip()[:60],
                "match_reason": str(item.get("match_reason") or "").strip()[:360],
                "requirements": [str(r).strip() for r in reqs if str(r).strip()][:5] if isinstance(reqs, list) else [],
                "typical_window": str(item.get("typical_window") or "Check official website").strip()[:120],
                "funding": str(item.get("funding") or "Varies by program").strip()[:80],
                "search_query": str(item.get("search_query") or f"{item.get('name')} official apply").strip()[:160],
            }
        )

    if not recs:
        raise HTTPException(status_code=502, detail="No university recommendations were returned. Please try again.")

    result = {
        "summary": str(data.get("summary") or "").strip()[:400],
        "countries": countries,
        "program_type": body.program_type,
        "recommendations": recs,
    }
    save_id = _try_save_opportunity(
        user["id"], "universities", f"Exchange & Universities ({', '.join(countries[:3])})", result
    )
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_opportunities"}).execute()
    return {
        "id": save_id,
        **result,
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.post("/internships")
def recommend_internships(body: InternshipsRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    profile = _infer_study_profile(user["id"])

    country = body.country.strip() or "Pakistan"
    cities = [c.strip() for c in body.cities if c.strip()] or ["Lahore", "Islamabad", "Karachi"]
    prompt_lines = [
        f"Student major / degree: {body.major.strip() or 'Infer from studied subjects'}",
        f"Current semester / year: {body.semester.strip() or 'Undergraduate student'}",
        f"Target country: {country}",
        f"Target cities (cover ALL selected cities): {', '.join(cities)}",
        f"Opportunity type: {body.opportunity_type.strip()}",
        f"Studied documents & courses in RecallAI: {', '.join(profile['subjects']) or 'General university coursework'}",
        f"Top studied topics: {', '.join(profile['topics']) or 'Not specified'}",
        f"Extra student interests / tech stack: {body.interests.strip() or 'None'}",
    ]

    try:
        data = parse_json(generate_json(INTERNSHIPS_SYSTEM, "\n".join(prompt_lines)))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Internship recommendation failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="Could not generate internship & job recommendations right now. Please try again.",
        )

    raw_opps = data.get("opportunities") if isinstance(data, dict) else []
    opps = []
    for item in raw_opps if isinstance(raw_opps, list) else []:
        if not isinstance(item, dict) or not str(item.get("company") or "").strip():
            continue
        skills = item.get("skills_asked")
        opps.append(
            {
                "company": str(item.get("company")).strip()[:120],
                "role": str(item.get("role") or body.opportunity_type).strip()[:140],
                "city": str(item.get("city") or cities[0]).strip()[:80],
                "country": str(item.get("country") or country).strip()[:80],
                "opportunity_type": str(item.get("opportunity_type") or "Internship").strip()[:60],
                "match_reason": str(item.get("match_reason") or "").strip()[:360],
                "skills_asked": [str(s).strip() for s in skills if str(s).strip()][:6] if isinstance(skills, list) else [],
                "hiring_season": str(item.get("hiring_season") or "Check official careers page").strip()[:120],
                "search_query": str(
                    item.get("search_query") or f"{item.get('company')} {item.get('role')} careers apply"
                ).strip()[:160],
            }
        )

    if not opps:
        raise HTTPException(status_code=502, detail="No internship opportunities were returned. Please try again.")

    result = {
        "summary": str(data.get("summary") or "").strip()[:400],
        "country": country,
        "cities": cities,
        "opportunities": opps,
    }
    save_id = _try_save_opportunity(
        user["id"], "internships", f"{country} ({', '.join(cities[:3])}) — {body.opportunity_type}", result
    )
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_opportunities"}).execute()
    return {
        "id": save_id,
        **result,
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.post("/prepare")
def prepare_for_opportunity(body: CareerPrepRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    profile = _infer_study_profile(user["id"])

    style_instruction, is_roman_urdu = build_style_instruction("example", body.language)
    if is_roman_urdu:
        style_note = (
            f"Write explanations, examples, strong_answer, details, and checklist in Roman Urdu "
            f"(Urdu written in English letters, keeping technical terms in English). {style_instruction}"
        )
    else:
        style_note = "Write clearly with concrete real-world industry/academic examples."

    system = PREP_SYSTEM.replace("__STYLE__", style_note)
    prompt = "\n".join(
        [
            f"Target type: {'International University / Exchange Program' if body.target_kind == 'university' else 'Industry Internship / Job Program'}",
            f"Target name: {body.target_name.strip()}",
            f"Role / Program track: {body.role_or_program.strip() or 'General'}",
            f"Location: {body.country_city.strip() or 'Not specified'}",
            f"Student degree / major: {body.major.strip() or 'Computer Science / Software Engineering (infer from subjects)'}",
            f"Background context (only for knowing the student's field — DO NOT limit questions to these files): {', '.join(profile['subjects'][:5]) or 'Undergraduate coursework'}",
            "Make sure questions and concepts cover the FULL real-world technical fundamentals, general knowledge / aptitude, and behavioral/panel areas for this target — NOT only topics from uploaded files.",
        ]
    )

    try:
        data = parse_json(generate_json(system, prompt))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Career prep generation failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="Could not generate the preparation guide right now. Please try again.",
        )

    if not isinstance(data, dict):
        raise HTTPException(status_code=502, detail="Invalid preparation guide returned. Please try again.")

    # Parse & normalize test breakdown percentages so they cleanly sum to 100
    raw_bd = data.get("test_breakdown") if isinstance(data.get("test_breakdown"), dict) else {}

    def _safe_pct(val, default):
        try:
            n = int(round(float(val)))
            return max(0, min(100, n))
        except (TypeError, ValueError):
            return default

    default_tech = 40 if body.target_kind == "university" else 60
    default_gk = 30 if body.target_kind == "university" else 20
    default_beh = 30 if body.target_kind == "university" else 20
    t_pct = _safe_pct(raw_bd.get("technical_percent"), default_tech)
    g_pct = _safe_pct(raw_bd.get("general_knowledge_percent"), default_gk)
    b_pct = _safe_pct(raw_bd.get("behavioral_percent"), default_beh)
    pct_sum = t_pct + g_pct + b_pct
    if pct_sum <= 0:
        t_pct, g_pct, b_pct = default_tech, default_gk, default_beh
    elif pct_sum != 100:
        t_pct = round(100 * t_pct / pct_sum)
        g_pct = round(100 * g_pct / pct_sum)
        b_pct = max(0, 100 - t_pct - g_pct)

    test_breakdown = {
        "technical_percent": t_pct,
        "general_knowledge_percent": g_pct,
        "behavioral_percent": b_pct,
        "pattern_summary": str(raw_bd.get("pattern_summary") or "").strip()[:400],
    }

    most_tested_topics = []
    for mt in data.get("most_tested_topics") if isinstance(data.get("most_tested_topics"), list) else []:
        if isinstance(mt, dict) and str(mt.get("topic") or "").strip():
            most_tested_topics.append(
                {
                    "topic": str(mt.get("topic")).strip()[:100],
                    "weight_percent": _safe_pct(mt.get("weight_percent"), 15),
                    "category": str(mt.get("category") or "Technical").strip()[:40],
                    "why_common": str(mt.get("why_common") or "").strip()[:240],
                }
            )
    most_tested_topics.sort(key=lambda x: -x["weight_percent"])

    concepts = []
    for c in data.get("key_concepts") if isinstance(data.get("key_concepts"), list) else []:
        if isinstance(c, dict) and str(c.get("concept") or "").strip():
            concepts.append(
                {
                    "concept": str(c.get("concept")).strip()[:120],
                    "category": str(c.get("category") or "Technical").strip()[:40],
                    "why_asked": str(c.get("why_asked") or "").strip()[:300],
                    "explanation_with_example": str(c.get("explanation_with_example") or "").strip()[:800],
                }
            )

    interview_qs = []
    for q in data.get("interview_questions") if isinstance(data.get("interview_questions"), list) else []:
        if isinstance(q, dict) and str(q.get("question") or "").strip():
            interview_qs.append(
                {
                    "question": str(q.get("question")).strip()[:300],
                    "category": str(q.get("category") or "Technical").strip()[:50],
                    "strong_answer": str(q.get("strong_answer") or "").strip()[:1000],
                }
            )

    raw_tip = data.get("project_or_sop_tip") if isinstance(data.get("project_or_sop_tip"), dict) else {}
    checklist = [
        str(x).strip()[:200]
        for x in (data.get("prep_checklist") if isinstance(data.get("prep_checklist"), list) else [])
        if str(x).strip()
    ][:8]

    prep = {
        "title": str(data.get("title") or f"Prep Guide: {body.target_name}").strip()[:140],
        "overview": str(data.get("overview") or "").strip()[:500],
        "language": "roman_urdu" if is_roman_urdu else "english",
        "target_kind": body.target_kind,
        "test_breakdown": test_breakdown,
        "most_tested_topics": most_tested_topics[:8],
        "key_concepts": concepts,
        "interview_questions": interview_qs,
        "project_or_sop_tip": {
            "heading": str(raw_tip.get("heading") or "Standout Application Tip").strip()[:140],
            "details": str(raw_tip.get("details") or "").strip()[:1000],
        },
        "prep_checklist": checklist,
    }
    save_id = _try_save_opportunity(user["id"], "prep", prep["title"], prep)
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_career_prep"}).execute()
    return {
        "id": save_id,
        "prep": prep,
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


def _fallback_flowchart(subtopic: str, nodes: list[dict]) -> str:
    safe_root = re.sub(r'["\n\r]', "", subtopic)[:40] or "Topic"
    lines = ["flowchart TD", f'  R["{safe_root}"]']
    for idx, node in enumerate(nodes[:6]):
        label = re.sub(r'["\n\r]', "", str(node.get("label") or f"Step {idx + 1}"))[:42]
        nid = f"N{idx}"
        lines.append(f'  R --> {nid}["{label}"]')
    return "\n".join(lines)


@router.post("/topic-subtopics")
def get_topic_subtopics(body: TopicSubtopicsRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    style_instruction, is_roman_urdu = build_style_instruction("example", body.language)
    style_note = (
        f"Write 'summary' in Roman Urdu keeping technical names in English. {style_instruction}"
        if is_roman_urdu
        else "Keep subtopic names crisp and standard."
    )
    system = SUBTOPICS_SYSTEM.replace("__STYLE__", style_note)
    prompt = "\n".join(
        [
            f"Main topic: {body.topic.strip()}",
            f"Category: {body.category.strip()}",
            f"Target opportunity / role: {body.target_name.strip()} ({body.role_or_program.strip()})"
            if body.target_name.strip()
            else "Context: University & technical interview preparation",
        ]
    )
    try:
        data = parse_json(generate_json(system, prompt))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Subtopics generation failed: {error!r}")
        raise HTTPException(status_code=502, detail="Could not load subtopics right now. Please try again.")

    raw_subs = data.get("subtopics") if isinstance(data, dict) else []
    subtopics = []
    for item in raw_subs if isinstance(raw_subs, list) else []:
        if isinstance(item, dict) and str(item.get("name") or "").strip():
            subtopics.append(
                {
                    "name": str(item.get("name")).strip()[:90],
                    "summary": str(item.get("summary") or "").strip()[:220],
                    "importance": str(item.get("importance") or "Core").strip()[:30],
                }
            )
    if not subtopics:
        raise HTTPException(status_code=502, detail="No subtopics returned. Please try again.")

    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_subtopics"}).execute()
    return {
        "topic": body.topic.strip(),
        "subtopics": subtopics[:6],
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.post("/subtopic-detail")
def get_subtopic_detail(body: SubtopicDetailRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    style_instruction, is_roman_urdu = build_style_instruction("example", body.language)
    style_note = (
        f"Write 'summary', 'key_points', 'example', and 'interview_tip' in Roman Urdu keeping technical terms in English. {style_instruction}"
        if is_roman_urdu
        else "Keep explanations clear, structured, and concrete."
    )
    system = SUBTOPIC_DETAIL_SYSTEM.replace("__STYLE__", style_note)
    prompt = "\n".join(
        [
            f"Parent topic: {body.topic.strip()}",
            f"Subtopic to explain & visualize: {body.subtopic.strip()}",
            f"Target role/program: {body.target_name.strip() or 'Technical & Academic Prep'}",
        ]
    )
    try:
        data = parse_json(generate_json(system, prompt))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Subtopic detail failed: {error!r}")
        raise HTTPException(status_code=502, detail="Could not load subtopic details right now. Please try again.")

    if not isinstance(data, dict):
        raise HTTPException(status_code=502, detail="Invalid subtopic detail returned.")

    visual_nodes = []
    for n in data.get("visual_nodes") if isinstance(data.get("visual_nodes"), list) else []:
        if isinstance(n, dict) and str(n.get("label") or "").strip():
            visual_nodes.append(
                {
                    "label": str(n.get("label")).strip()[:80],
                    "role": str(n.get("role") or "").strip()[:220],
                }
            )

    visual_kind = str(data.get("visual_kind") or "flowchart").strip().lower()
    if visual_kind not in ("flowchart", "mindmap", "class", "erd", "sequence"):
        visual_kind = "flowchart"

    mermaid_code = clean_mermaid_code(data.get("mermaid_code", ""), visual_kind)
    if not mermaid_code:
        mermaid_code = _fallback_flowchart(body.subtopic.strip(), visual_nodes)

    key_points = [
        str(p).strip()[:240]
        for p in (data.get("key_points") if isinstance(data.get("key_points"), list) else [])
        if str(p).strip()
    ][:6]

    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_subtopic_detail"}).execute()
    return {
        "topic": body.topic.strip(),
        "subtopic": str(data.get("subtopic") or body.subtopic).strip()[:120],
        "summary": str(data.get("summary") or "").strip()[:900],
        "key_points": key_points,
        "example": str(data.get("example") or "").strip()[:900],
        "interview_tip": str(data.get("interview_tip") or "").strip()[:400],
        "visual_kind": visual_kind,
        "mermaid_code": mermaid_code,
        "visual_nodes": visual_nodes[:6],
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.delete("/saved/{save_id}")
def delete_saved_opportunity(save_id: str, user=Depends(get_current_user)):
    row = require_owned_row("opportunity_saves", save_id, user["id"], "Saved item")
    supabase.table("opportunity_saves").delete().eq("id", row["id"]).eq("user_id", user["id"]).execute()
    return {"deleted": row["id"]}
