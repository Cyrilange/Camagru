COMPOSE_FILE = docker-compose.yml

COMPOSE := $(shell \
	if docker compose version >/dev/null 2>&1; then \
		echo "docker compose"; \
	elif docker-compose version >/dev/null 2>&1; then \
		echo "docker-compose"; \
	fi)

.DEFAULT_GOAL := all

all: up

check:
	@command -v docker >/dev/null 2>&1 || { \
		echo "Error: Docker is not installed."; exit 1; \
	}
	@docker info --format '{{.ServerVersion}}' >/dev/null || { \
		echo "Docker must be accessible from your user account. See the Docker error above." >&2; \
		exit 1; \
	}
	@test -n "$(COMPOSE)" || { \
		echo "Error: Docker Compose is not installed."; exit 1; \
	}

backend/.env:
	@umask 077; { \
		printf '%s\n' DB_HOST=db DB_PORT=3306 DB_USER=camagru DB_NAME=camagru MARIADB_DATABASE=camagru MARIADB_USER=camagru; \
		password=$$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n'); \
		printf 'DB_PASSWORD=%s\nMARIADB_PASSWORD=%s\n' "$$password" "$$password"; \
		printf 'MARIADB_ROOT_PASSWORD=%s\n' "$$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"; \
	} > $@

up: check backend/.env
	@if $(COMPOSE) up --help | grep -q -- '--wait'; then \
		$(COMPOSE) -f $(COMPOSE_FILE) up --build --wait; \
	else \
		$(COMPOSE) -f $(COMPOSE_FILE) up --build -d; \
	fi
	@app_url=$$($(COMPOSE) -f $(COMPOSE_FILE) exec -T backend printenv APP_URL) && \
		mail_address=$$($(COMPOSE) -f $(COMPOSE_FILE) port mail 8025) && \
		printf 'Camagru: %s\nMailpit: http://localhost:%s\n' "$$app_url" "$${mail_address##*:}"

down: check
	@$(COMPOSE) -f $(COMPOSE_FILE) down

logs: check
	@$(COMPOSE) -f $(COMPOSE_FILE) logs -f

ps: check
	@$(COMPOSE) -f $(COMPOSE_FILE) ps

clean: down

fclean: check
	@$(COMPOSE) -f $(COMPOSE_FILE) down -v --remove-orphans

re: clean
	@$(MAKE) all

.PHONY: all check up down logs ps clean fclean re
