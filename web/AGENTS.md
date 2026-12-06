# web/ — live link page and demo dashboard

Served by the API on ECS (no other hosting). Plain HTML + a little JS, or templates rendered by FastAPI.

- `/live/{token}`: what a contact sees from the SMS/email link. Current decision, reason, last update time, Arabic and English. No login; token expires after 24 h.
- `/demo`: for judges. Live readings, pollution type, confidence, decision and model version for a chosen device; "Simulated" badge when relevant.
- Both poll the API; nothing is stored in the browser except the chosen language.
