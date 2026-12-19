FROM postgres:17-alpine
RUN apk add --no-cache aws-cli
COPY backup-loop.sh /usr/local/bin/backup-loop
RUN chmod 755 /usr/local/bin/backup-loop
ENTRYPOINT ["/usr/local/bin/backup-loop"]
