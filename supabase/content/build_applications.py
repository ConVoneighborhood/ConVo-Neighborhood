"""Builds onboarding_applications.sql: the Contractor Application (Stage 1, step 1)
and the Job Seeker Consultation Intake (mentor/consultant form).
Run from the repo root: python3 supabase/content/build_applications.py"""
import json, uuid

NS = uuid.UUID("6f1c2a52-0c5e-4a8e-9a57-c0a0c0a0cfa1")  # same namespace as the onboarding seed
uid = lambda *p: str(uuid.uuid5(NS, "/".join(p)))


def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, (dict, list)): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(v).replace("'", "''") + "'"


def sec(t, h=None): return ("section", t, h, False, None)
def short(t, req=True, h=None): return ("short_text", t, h, req, None)
def para(t, req=True, h=None): return ("paragraph", t, h, req, None)
def mc(t, opts, req=True, h=None): return ("multiple_choice", t, h, req, opts)
def cb(t, opts, req=True, h=None): return ("checkboxes", t, h, req, opts)
def date(t, req=True): return ("date", t, None, req, None)


LEVEL = lambda area: [f'Beginner: "I have little to no experience in {area}, or I have previous experience but need to refresh my skills."',
                      f'Intermediate: "I understand the fundamentals of {area} but am still learning and looking to improve my skills."',
                      f'Expert: "I\'m strong in {area}, but I\'m still looking to expand my knowledge in areas such as digital strategy, KPIs and performance metrics."',
                      f'Scholar: "I know {area} inside and out. I can do it with my eyes closed."']

contractor = {
    "slug": "contractor-application", "title": "Contractor Application", "kind": "profile", "stage": "welcome", "position": 0,
    "google_form_id": "1VA6l_oSjJ2MA3PEgcRblWZlayR3V2vsxE5OUuKGR3II",
    "description": ("CVN's Primary Positions List\nPlease review all the positions to understand the role you are applying for. Answer the questions below "
                    "to the best of your ability so we can review your application before your interview.\nIf you have already completed your interview, "
                    "you're on the right track! Allow your recruiter or supervisor to provide you with the resources you need to focus on the position you "
                    "will be growing into.\nWe look forward to understanding how you think and discovering how we can get to know one another as we work "
                    "together to change the way workplaces develop their team members.\nRemember: \"You were created to create!\"\nWe want to start a "
                    "conversation that encourages you, as a professional, to explore your ideas more deeply and share your knowledge, creativity, inventions "
                    "and ideas with the world. Use your words to spread knowledge, inspire others and move people.\nGood luck!"),
    "items": [
        sec("ConVo Neighborhood (CVN) © 2026"),
        mc("Are you looking for full time, part time or PRN?", ["Full time", "Part time", "PRN (On-call & as needed)"]),
        mc("What position are you applying for?", ["Business & Branding Consultant", "Website Development Consultant", "Software Engineering & Technology Consultant",
                                                   "Photography Consultant", "Marketing & Media Consultant", "Ethics & Confidentiality Consultant", "Liaison Consultant",
                                                   "Financial Literacy Consultant", "Multicultural Graphic Design Consultant", "Multicultural Copywriting Consultant",
                                                   "GlobalVerse Virtual Events Consultant", "Educational Development Consultant", "Publisher Consultant"]),
        short("Link to your current resume (if available)", False, "Share it from Google Drive with \"Anyone with the link can view\" and paste the link here."),
        short("Link to your credentials: certifications, diplomas, GED, degrees (if available)", False, "One Google Drive folder link is fine. Do not upload IDs, passports or Social Security cards."),
        short("Full legal name"),
        short("Preferred name (if different)", False),
        short("Phone number"),
        short("City and state/province"),
        short("Country of residence"),
        short("What languages do you speak besides English?", False),
        mc("Preferred method of communication?", ["Call", "Text", "Email", "WhatsApp (if you live outside the U.S.)"]),
        short("Professional portfolio or website (if any)", False),
        para("Other relevant social media. \"We listen and we don't judge\" ;) We set goals with the people we hire, so don't be afraid to show us the real you.", False),
        mc("How did you learn about ConVo Neighborhood?", ["Word of mouth", "A consultant", "The internet", "Instagram", "Facebook", "Reddit", "Discord", "TikTok", "Twitter / X"]),
        mc("What's the highest level of education you have completed?", ["Didn't graduate middle school", "Didn't graduate high school", "High school diploma", "GED", "Some college", "Graduated college"]),
        para("Are you working toward any certifications or qualifications? If so, what are they?"),
        para("Are you good at developing ideas from the ground up? If so, describe a business you would create in one of these four industries: food, beauty, medical or health. Explain your idea, how you would develop it, and what would make it different from existing businesses in that industry."),
        mc("Have you ever worked as a 1099 contractor before?", ["Yes", "No"]),
        para("What companies, organizations or clients have you worked with? (Include side hustles or jobs where you had a professional role or task.)"),
        mc("Are you trainable and teachable?", ["Yes", "No"]),
        mc("What is your level of experience in sales?", LEVEL("sales")),
        mc("What is your level of experience in marketing?", LEVEL("marketing")),
        mc("What is your level of experience in freelancing?", LEVEL("freelancing")),
        mc("What is your level of experience in consulting?", LEVEL("consulting")),
        mc("What is your level of experience in business?", LEVEL("business")),
        mc("What is your level of experience in networking?", LEVEL("networking")),
        mc("What is your level of experience in training others?", LEVEL("training others")),
        mc("What is your level of experience in software engineering?", LEVEL("software engineering")),
        mc("What is your level of experience in website development?", LEVEL("website development")),
    ],
}

INCOME = ["Basic/Unskilled: $15K–$25K", "Foundational Skills: $25K–$35K", "Entry-Level Professional: $35K–$45K", "Developing Professional: $45K–$55K",
          "Intermediate Professional: $55K–$70K", "Skilled Professional: $70K–$90K", "Advanced Professional: $90K–$120K", "Specialized Expert: $120K–$150K",
          "Senior Expert / Executive: $150K–$200K", "Elite / Distinguished Professional: $200K–$300K+"]
READY = ["Further discovery", "Needs guidance", "Guidance but ready", "Ready!"]

jobseeker = {
    "slug": "job-seeker-consultation-intake", "title": "Job Seeker Consultation Intake", "kind": "supervisor_review", "stage": None, "position": 0,
    "google_form_id": "1_vuUF-9wlyR5VAKSoTOYR1sYkHwTwGe6NMLi15wRZ0I",
    "description": ("Filled in by the assigned Job Seeker Consultant during or right after a consultation. Choose the job seeker as the \"Supervisee\" above.\n"
                    "Use the Key Discovery Questions as a guide during the conversation, and record the client's answers in their own words.\n"
                    "Never collect IDs, passports, Social Security numbers or bank details in this form."),
    "items": [
        date("Official date of consultation"),
        short("Job seeker's full legal name"),
        short("Preferred name, artist name or business name", False),
        short("Phone"),
        short("Client city"), short("Client state"), short("Client country"), short("Client's county", False),
        mc("Are you legally authorized to work in your desired employment country?", ["Yes", "No"]),
        mc("Do we have permission to create a professional email for you? We will have access as well. Is that okay?", ["Yes", "No"]),
        para("What is your preferred work schedule?", False),
        para("What type of employment are you seeking? (Full-time, part-time, contract, remote, PRN \"on call\", etc.)", False),
        para("What diploma(s), college degree and/or certifications do you have?", False),
        para("How much work experience do you have in the workforce?", False),
        mc("Are you willing to relocate or commute?", ["Yes", "No"], False),
        cb("What is your current education level?", ["High School Diploma", "College Degree", "Certifications"], False),
        mc("Do you have an existing résumé?", ["Yes", "No"], False),
        short("Link to the client's résumé and credentials folder (if shared)", False, "Ask the client to share a Google Drive folder with you. Do not collect driver's licenses, state IDs or passports here."),
        para("Social media handles (Facebook, Instagram, X/Twitter, Tumblr, LinkedIn)", False),
        para("Are there any employment limitations or requirements the consultant should consider?", False),
        mc("When offered a position, when are you available to begin?", ["Open", "ASAP", "Need at least 1 week", "Need at least 2 weeks"], False),
        cb("What type of laptop do you have?", ["No laptop", "Apple", "Dell", "HP", "Lenovo", "Microsoft Surface", "ASUS", "Acer", "Samsung", "Chromebook", "Other"], False),
        mc("Do you have insurance?", ["Yes", "No"], False),
        mc("Client type", ["Job Seeker/Career Development", "Business Branding/Personal Brand", "Project Development/Business Launch", "Existing Client – Progress Review"], False),
        short("Website", False),
        mc("Current annual income?", INCOME, False),
        mc("New annual income expectations?", INCOME, False),
        cb("Current standing assessment for job search/career status", ["Actively seeking new opportunities", "Employed but exploring options", "Career transition/industry change", "Recent graduate or re-entering workforce", "Unemployed/between roles"], False),
        cb("Priority industry focus?", ["Agriculture, farming & food production", "Manufacturing & industrial production", "Energy, electricity & utilities", "Water, waste management & environmental services",
                                        "Construction, engineering & infrastructure", "Wholesale, retail & consumer trade", "Transportation, logistics & mobility", "Hospitality, tourism, restaurants & food service",
                                        "Publishing, media, entertainment & communication", "Technology, telecommunications & information services", "Professional, scientific, technical & consulting services",
                                        "Administrative, staffing & business support services", "Education, training & professional development", "Healthcare, medicine & life sciences",
                                        "Social services, community development & nonprofit organizations", "Arts, culture, entertainment, sports & recreation", "Personal, lifestyle & other consumer services",
                                        "Household, international & specialized activities", "Emerging, specialized & cross-industry sectors"], False),
        cb("Current standing assessment for business/brand maturity", ["Not at this level yet", "Ideas stage only", "Established but needs rebranding or growth", "Scaling/expansion phase", "No formal brand or online presence yet"], False),
        cb("Project/development stage", ["Not at this level yet", "Concept/ideation", "Planning & research", "Execution", "Stuck/needs troubleshooting", "Near completion/launch ready"], False),
        sec("Primary Goals & Objectives"),
        cb("What is the client hoping to achieve?", ["Build or strengthen personal/professional brand", "Launch or grow a business/project", "Develop skills or portfolio", "Network expansion/strategic connections", "Clarity, direction and next steps"], False),
        para("Primary goal (in the client's words)", False),
        para("Secondary goals/additional context", False),
        sec("Identified Needs"),
        cb("Career/job search support", ["Résumé/CV overhaul", "Cover letter/application materials", "Interview preparation", "Job search strategy & targeting", "Salary negotiation coaching"], False),
        cb("Project/business development", ["Not at this level yet", "Business plan/roadmap", "Go-to-market strategy", "Product/service positioning", "Pitch deck or investor materials", "Operational systems/process design"], False),
        cb("Branding & positioning", ["Not at this level yet", "Personal brand strategy", "Business branding identity/messaging", "Software development", "Website/portfolio development", "Content strategy/storytelling"], False),
        cb("Other support areas", ["Accountability/coaching structures", "Skill gap analysis", "Mindset/confidence building", "Other"], False),
        sec("Key Discovery Questions & Insights", "Use these guiding questions during the consultation and capture the key responses."),
        para("What does success look like for you in the next 3 to 6 months?", False),
        para("What have you already tried, and what results did you get?", False),
        para("How do you currently present yourself or your offering to the market?", False),
        para("What resources (time, budget, network, skills) can you commit?", False),
        para("Who else is involved in the decision or journey?", False),
        sec("Consultant Assessment & Recommended Approach", "Overall readiness: clarity of each area below."),
        mc("Readiness: Goals", READY, False), mc("Readiness: Professional skills", READY, False), mc("Readiness: Gifts/talents", READY, False),
        mc("Readiness: Business skills", READY, False), mc("Readiness: Wealth opportunities", READY, False),
        para("Recommended services package/engagement", False),
        cb("Priority focus areas (next 30 to 90 days)", ["Interview", "Structures", "Sales strategy", "Business growth", "Product development", "Business plan", "Website development", "Software development", "Ghostwriting/copywriting", "Work from home", "World travel", "Host events"], False),
        cb("Potential risks or red flags", ["Losing money", "Not making enough money", "Losing potential or current clients", "No marketing or advertising strategy", "Needs investors", "Needs extra hands (staff support or an assistant)", "Needs to know how much to invest", "Leaving a 9-to-5 and needs an exit plan"], False),
        sec("Closing review by assigned consultant"),
        short("Reviewed by consultant: professional name and current position"),
    ],
}

out = ["-- Contractor Application + Job Seeker Consultation Intake (from the CVN Google Forms). Re-runnable.", "begin;"]
for t in (contractor, jobseeker):
    tid = uid("test", t["slug"])
    stage = f"(select id from public.onboarding_stages where slug = {q(t['stage'])})" if t["stage"] else "null"
    out.append(f"insert into public.onboarding_tests (id, slug, stage_id, kind, title, description, duration_minutes, graded, pass_percent, position, google_form_id) values "
               f"({q(tid)}, {q(t['slug'])}, {stage}, {q(t['kind'])}, {q(t['title'])}, {q(t['description'])}, 20, false, null, {t['position']}, {q(t['google_form_id'])}) "
               "on conflict (id) do update set stage_id = excluded.stage_id, kind = excluded.kind, title = excluded.title, description = excluded.description, position = excluded.position, updated_at = now();")
    out.append(f"delete from public.onboarding_items where test_id = {q(tid)} and position > {len(t['items'])};")
    for i, (kind, prompt, help, req, opts) in enumerate(t["items"], 1):
        out.append(f"insert into public.onboarding_items (id, test_id, position, kind, prompt, help, required, points, options) values "
                   f"({q(uid('item', t['slug'], str(i)))}, {q(tid)}, {i}, {q(kind)}, {q(prompt)}, {q(help)}, {q(req)}, 0, {q(opts)}) "
                   "on conflict (id) do update set kind = excluded.kind, prompt = excluded.prompt, help = excluded.help, required = excluded.required, options = excluded.options;")
out.append("commit;")
out.append("select title, kind, (select count(*) from public.onboarding_items i where i.test_id = t.id) as items from public.onboarding_tests t where slug in ('contractor-application','job-seeker-consultation-intake');")
open("supabase/content/onboarding_applications.sql", "w").write("\n".join(out) + "\n")
print(len(contractor["items"]), len(jobseeker["items"]))
