"use strict";

/**
 * Ticket screenshots (table ticket_attachments, migration 010).
 *
 * The image bytes are stored in PostgreSQL (BYTEA) so every app instance
 * behind a load balancer serves the same files. Lists never select the bytes.
 */

const pool = require("./db");

const META_COLUMNS = "id, ticket_id, file_name, mime_type, size_bytes, uploaded_by, created_at";

/** The ticket fields needed to decide who may add or open its screenshots. */
async function findTicketRef(ticketIdOrCode) {
  const { rows } = await pool.query(
    `SELECT id, ticket_code, title, status, reporter_id, assignee_id
       FROM tickets
      WHERE id = $1 OR ticket_code = $1
      LIMIT 1`,
    [ticketIdOrCode]
  );
  return rows[0] || null;
}

/**
 * Saves one screenshot unless the ticket already has maxPerTicket of them.
 * @returns {Promise<object|null>} the saved row (without bytes), or null when the limit is reached
 */
async function insertAttachment({ id, ticketId, fileName, mimeType, content, uploadedBy, maxPerTicket }) {
  const { rows } = await pool.query(
    `INSERT INTO ticket_attachments (id, ticket_id, file_name, mime_type, size_bytes, content, uploaded_by)
     SELECT $1::TEXT, $2::TEXT, $3::TEXT, $4::TEXT, $5::INTEGER, $6::BYTEA, $7::TEXT
      WHERE (SELECT COUNT(*) FROM ticket_attachments WHERE ticket_id = $2::TEXT) < $8::INTEGER
     RETURNING ${META_COLUMNS}`,
    [id, ticketId, fileName, mimeType, content.length, content, uploadedBy, maxPerTicket]
  );
  return rows[0] || null;
}

/** A ticket's screenshots in upload order, without the bytes. */
async function listAttachments(ticketId) {
  const { rows } = await pool.query(
    `SELECT ${META_COLUMNS} FROM ticket_attachments WHERE ticket_id = $1 ORDER BY created_at, id`,
    [ticketId]
  );
  return rows;
}

/** One screenshot with its bytes, only if it belongs to the ticket. */
async function readAttachment(ticketId, attachmentId) {
  const { rows } = await pool.query(
    `SELECT id, file_name, mime_type, size_bytes, content, created_at
       FROM ticket_attachments
      WHERE id = $1 AND ticket_id = $2`,
    [attachmentId, ticketId]
  );
  return rows[0] || null;
}

/** Removes the screenshots of deleted tickets (one statement for any number of tickets). */
async function deleteAttachmentsForTickets(ticketIds) {
  if (!ticketIds.length) return 0;
  const { rowCount } = await pool.query("DELETE FROM ticket_attachments WHERE ticket_id = ANY($1::TEXT[])", [
    ticketIds,
  ]);
  return rowCount;
}

module.exports = {
  findTicketRef,
  insertAttachment,
  listAttachments,
  readAttachment,
  deleteAttachmentsForTickets,
};
