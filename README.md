# Nafas

**A small air sensor and app that help people with asthma know when the air around them is safe.**

> Entry for the **11th Huawei ICT Competition — Innovation Competition**
> **Topic 1:** Creating Innovative AI Applications Powered by Huawei Cloud
> **Applicable fields:** Daily life and personal health; intelligent home, school, office and clinic.

> **Status:** in development. App screens (mock data) and the simulator are built; API, ML, web and firmware are not yet.

---

## The problem

Many people in Bahrain live with asthma, and common triggers such as dust, smoke and strong smells are invisible until they start coughing. Existing air monitors show numbers that most people cannot turn into a decision.

## The idea

Nafas is a low-cost air sensor connected to an AI service on Huawei Cloud. Instead of showing numbers, it gives a simple answer: **Stay**, **Careful** or **Leave**, with a short reason, in Arabic and English.

It can be used as a room monitor at home, at school or in a clinic, or carried on the go.

## Who it helps

People with asthma, allergies, or heart or lung conditions, older adults, pregnant women and parents of young children.

---

## Team

**University:** Bahrain Polytechnic  
**Team name:** Nafas

| Role | Name |
|---|---|
| Instructor | Dr. Abdelhameed Fawzy |
| Student (team leader) | Hajar Khaled Aljafen |
| Student | Rawan Yusuf Mahmood |
| Student | Mariam Sayed Haider Hashem |

## For the team: getting started

1. **Read [`AGENTS.md`](AGENTS.md)** — architecture, rules and how we work. AI coding agents read it too (`CLAUDE.md` and `.kiro/steering/` point to it).
2. **Pick any task** on the GitHub Project **Nafas** (Board view) whose blockers are done: assign yourself, move it to *In Progress*. No fixed roles.
3. **Run the local stack** (stand-ins for Huawei Cloud until the account is ready):
   ```bash
   cp .env.example .env
   docker compose up -d        # MySQL, Redis, Mosquitto
   ```
4. **Python 3.11 environment** (once per laptop):
   ```bash
   brew install python@3.11
   python3.11 -m venv .venv
   source .venv/bin/activate     # each new terminal, or use direnv to do it automatically
   ```
   Optional: `brew install direnv`, then `echo 'source .venv/bin/activate' > .envrc && direnv allow`.
5. **Push** to `main` (or a short branch you merge yourself) with `Closes #<issue>` in the commit. CI must stay green.

| Folder | What goes there |
|---|---|
| `contract/` | Device message schema (change only together) |
| `simulator/` | Synthetic data + virtual device |
| `ml/` | Features, rules, training, evaluation |
| `api/` | FastAPI API, decision engine, alerts |
| `web/` | Live link page, judges' demo page |
| `app/` | React Native app (Arabic + English); iPhone first (iOS simulator, real iPhone for the national demo); push, Android and stores optional later |
| `infra/` | DB schema, local broker, Huawei Cloud provisioning skill |
| `firmware/` | ESP32-C3 code (after hardware arrives) |
| `docs/` | Plan, decisions, evidence for judges, metrics |
