const asyncHandler = require('express-async-handler');
const ticketService = require('../services/ticketService');
const { parsePositiveInt } = require('../utils/params');

const getTickets = asyncHandler(async (req, res) => {
  const tickets = await ticketService.listTickets(req.user);
  res.json({ success: true, tickets });
});

const createTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.createTicket(req.user, req.body, req);
  res.status(201).json({ success: true, ticket });
});

const replyTicket = asyncHandler(async (req, res) => {
  const message = await ticketService.replyTicket(parsePositiveInt(req.params.id, 'id'), req.user, req.body, req);
  res.status(201).json({ success: true, message });
});

const updateStatus = asyncHandler(async (req, res) => {
  const ticket = await ticketService.updateTicketStatus(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    req.body.status,
    req,
  );
  res.json({ success: true, ticket });
});

const getActiveSessions = asyncHandler(async (_req, res) => {
  const sessions = await ticketService.listActiveSessions();
  res.json({ success: true, sessions });
});

const getCandidateContext = asyncHandler(async (req, res) => {
  const context = await ticketService.getTicketCandidateContext(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
  );
  res.json({ success: true, ...context });
});

const rejectRetake = asyncHandler(async (req, res) => {
  const ticket = await ticketService.rejectExamRetakeRequest(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    req.body,
    req,
  );
  res.json({ success: true, ticket });
});

const grantMakeup = asyncHandler(async (req, res) => {
  const authorization = await ticketService.grantExamMakeup(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    req.body,
    req,
  );
  res.status(201).json({ success: true, authorization });
});

module.exports = {
  getTickets,
  createTicket,
  replyTicket,
  updateStatus,
  getActiveSessions,
  getCandidateContext,
  rejectRetake,
  grantMakeup,
};
