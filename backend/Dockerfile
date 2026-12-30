FROM python:3.11-slim
WORKDIR /srv
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    STRIDEGUARD_ENV=production \
    STRIDEGUARD_DEMO_MODE=false
RUN apt-get update && apt-get install -y --no-install-recommends libegl1 libgl1 libgles2 libglib2.0-0 libgomp1 libportaudio2 && rm -rf /var/lib/apt/lists/*
COPY backend/requirements-dev.txt .
RUN pip install --no-cache-dir -r requirements-dev.txt && useradd -m stride
COPY backend backend
COPY data/pose.task data/pose.task
USER stride
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"
CMD ["uvicorn","backend.main:app","--host","0.0.0.0","--port","8000","--no-access-log"]
