COMPOSE_FILE = docker-compose.yml
COMPOSE = docker compose -f $(COMPOSE_FILE)

all: up

backend/.env:
	@umask 077; { \
		printf '%s\n' DB_HOST=db DB_PORT=3306 DB_USER=camagru DB_NAME=camagru MARIADB_DATABASE=camagru MARIADB_USER=camagru; \
		password=$$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n'); \
		printf 'DB_PASSWORD=%s\nMARIADB_PASSWORD=%s\n' "$$password" "$$password"; \
		printf 'MARIADB_ROOT_PASSWORD=%s\n' "$$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"; \
	} > $@

up: backend/.env
	@$(COMPOSE) up --build --wait

down:
	@$(COMPOSE) down

logs:
	@$(COMPOSE) logs -f

ps:
	@$(COMPOSE) ps

clean: down

fclean:
	@$(COMPOSE) down -v --remove-orphans

re: clean
	@$(MAKE) all

.PHONY: all up down logs ps clean fclean re
