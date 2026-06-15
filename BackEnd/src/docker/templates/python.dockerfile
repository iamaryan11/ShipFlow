FROM python:3.11-slim

# Edge Case: Forces python to flush logs to stdout/stderr in real-time
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# Install system dependencies that some python libraries (like psycopg2) require to build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

# Edge Case: Django requires binding to 0.0.0.0, NOT 127.0.0.1, to be reached from outside the container
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]