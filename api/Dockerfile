# Build from the repo root, so ml/ goes into the image (the API imports it, never copies it):
#   docker build -f api/Dockerfile -t nafas-api .
FROM python:3.11-slim

WORKDIR /srv
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

COPY api/requirements.txt api/requirements.txt
RUN pip install --no-cache-dir -r api/requirements.txt

COPY api api
COPY ml ml
COPY contract/payload.schema.json contract/payload.schema.json

EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "api.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
