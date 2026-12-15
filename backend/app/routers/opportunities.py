from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.routers.chat import ai_usage, build_style_instruction
from app.routers.documents import get_plan
from app.routers.quizzes import parse_json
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


def _check_ai_limit(user_id: str) -> dict:
    plan = get_plan(user_id)
    used = ai_usage(user_id, plan)
    if used["ai_used"] >= used["ai_limit"]:
        raise HTTPException(
            status_code=403,
            detail=f"The {plan} plan allows {used['ai_limit']} AI requests a month. Upgrade to do more.",
        )
    return used


def _infer_study_profile(user_id: str) -> dict:
    """Detect what the student is studying from their RecallAI library, quizzes, papers & visuals."""
    subjects: list[str] = []
    topics: list[str] = []
    seen_s: set[str] = set()
    seen_t: set[str] = set()

    def add_subject(val: str):
        clean = (val or "").strip()
        if clean and clean.lower() not in seen_s:
            seen_s.add(clean.lower())
            subjects.append(clean[:80])

    def add_topic(val: str):
        clean = (val or "").strip()
        if clean and clean.lower() not in seen_t and clean.lower() != "general":
            seen_t.add(clean.lower())
            topics.append(clean[:60])

    try:
        docs = (
            supabase.table("documents")
            .select("title")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(15)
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
            .limit(30)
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
            .limit(10)
            .execute()
            .data
        )
        for dg in diags:
            add_topic(dg.get("title", ""))
    except Exception:
        pass

    return {
        "subjects": subjects[:10],
        "topics": topics[:16],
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


@router.delete("/saved/{save_id}")
def delete_saved_opportunity(save_id: str, user=Depends(get_current_user)):
    try:
        supabase.table("opportunity_saves").delete().eq("id", save_id).eq("user_id", user["id"]).execute()
    except Exception:
        raise HTTPException(status_code=404, detail="Saved item not found.")
    return {"deleted": save_id}
