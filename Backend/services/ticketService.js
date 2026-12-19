const { prisma } = require('../config/db');
const { AppError } = require('../middleware/errorMiddleware');
const { logAudit } = require('../utils/audit');
const { createNotification } = require('./notificationService');

async function listTickets(user) {
  const canViewAll = user.isAdmin || user.permissions?.includes('tickets.view_all');
  const where = canViewAll ? {} : { userId: user.id };

  return prisma.supportTicket.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      user: { select: { id: true, username: true, fullName: true, email: true } },
      assignedTo: { select: { id: true, username: true, fullName: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
        where: canViewAll ? {} : { isInternal: false },
        include: {
          sender: { select: { id: true, username: true, fullName: true } },
        },
      },
    },
  });
}

async function createTicket(actor, data, req) {
  const userId = typeof actor === 'object' ? actor.id : actor;
  const user = typeof actor === 'object' ? actor : null;
  const isStaff = Boolean(user && (user.isAdmin || user.permissions?.includes('tickets.view_all')));

  if (data.attemptId && !isStaff) {
    const attempt = await prisma.examAttempt.findUnique({
      where: { id: data.attemptId },
      select: { id: true, userId: true },
    });
    if (!attempt || attempt.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only reference your own exam attempts in support tickets.');
    }
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      userId,
      category: data.category,
      priority: data.priority,
      subject: data.subject,
      attemptId: data.attemptId || null,
      questionId: data.questionId || null,
      messages: {
        create: {
          senderId: userId,
          body: data.body,
          isInternal: false,
        },
      },
    },
    include: {
      user: { select: { id: true, username: true, fullName: true, email: true } },
      messages: {
        include: { sender: { select: { id: true, username: true, fullName: true } } },
      },
    },
  });

  await logAudit({
    actorId: userId,
    action: 'TICKET_CREATED',
    targetType: 'SupportTicket',
    targetId: ticket.id,
    req,
    metadata: { category: ticket.category },
  });

  return ticket;
}

async function replyTicket(ticketId, user, { body, isInternal }, req) {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const canReplyAll = user.isAdmin || user.permissions?.includes('tickets.view_all');
  if (ticket.userId !== user.id && !canReplyAll) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot reply to this ticket.');
  }

  if (ticket.status === 'CLOSED') {
    if (!canReplyAll) {
      throw new AppError(
        400,
        'TICKET_CLOSED',
        'This ticket is closed and can no longer receive replies. Please open a new ticket if needed.',
      );
    }
    if (!isInternal) {
      throw new AppError(
        400,
        'TICKET_CLOSED_INTERNAL_ONLY',
        'Only internal staff notes are allowed on a closed ticket. Reopen the ticket to reply publicly.',
      );
    }
  }

  const msg = await prisma.$transaction(async (tx) => {
    const created = await tx.ticketMessage.create({
      data: {
        ticketId,
        senderId: user.id,
        body,
        isInternal: canReplyAll ? Boolean(isInternal) : false,
      },
      include: { sender: { select: { id: true, username: true, fullName: true } } },
    });

    await tx.supportTicket.update({
      where: { id: ticketId },
      data: {
        updatedAt: new Date(),
        ...(canReplyAll && !ticket.assignedToId && ticket.status !== 'CLOSED'
          ? { assignedToId: user.id, status: 'IN_REVIEW' }
          : {}),
      },
    });

    return created;
  });

  if (canReplyAll && !isInternal && ticket.userId !== user.id) {
    await createNotification({
      userId: ticket.userId,
      type: 'SYSTEM',
      titleFa: 'پاسخ جدید پشتیبانی',
      titleEn: 'New Support Reply',
      bodyFa: `پاسخ جدیدی برای تیکت «${ticket.subject}» ثبت شد.`,
      bodyEn: `A staff member replied to your ticket "${ticket.subject}".`,
      link: '/support',
    });
  }

  await logAudit({
    actorId: user.id,
    action: 'TICKET_REPLIED',
    targetType: 'SupportTicket',
    targetId: ticketId,
    req,
  });

  return msg;
}

async function updateTicketStatus(ticketId, user, status, req) {
  const existing = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!existing) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  }

  const ticket = await prisma.supportTicket.update({
    where: { id: ticketId },
    data: {
      status,
      assignedToId: user.id,
    },
  });

  if (existing.userId !== user.id && existing.status !== status) {
    await createNotification({
      userId: existing.userId,
      type: 'SYSTEM',
      titleFa: 'تغییر وضعیت تیکت پشتیبانی',
      titleEn: 'Support Ticket Status Updated',
      bodyFa: `وضعیت تیکت «${existing.subject}» به ${status} تغییر یافت.`,
      bodyEn: `The status of your ticket "${existing.subject}" changed to ${status}.`,
      link: '/support',
    });
  }

  await logAudit({
    actorId: user.id,
    action: 'TICKET_STATUS_UPDATED',
    targetType: 'SupportTicket',
    targetId: ticketId,
    req,
    metadata: { status },
  });

  return ticket;
}

async function listActiveSessions() {
  const sessions = await prisma.examAttempt.findMany({
    where: { status: 'IN_PROGRESS' },
    orderBy: { startedAt: 'desc' },
    take: 50,
    include: {
      user: { select: { id: true, username: true, email: true } },
      exam: { select: { id: true, titleFa: true, titleEn: true, mode: true } },
      _count: { select: { answers: true } },
    },
  });

  return sessions.map((s) => ({
    id: s.id,
    user: s.user,
    exam: s.exam,
    startedAt: s.startedAt,
    deadlineAt: s.deadlineAt,
    remainingSeconds: Math.max(0, Math.floor((s.deadlineAt.getTime() - Date.now()) / 1000)),
    answeredCount: s._count.answers,
    totalQuestions: s.totalQuestions,
    tabSwitchCount: s.tabSwitchCount,
  }));
}

module.exports = {
  listTickets,
  createTicket,
  replyTicket,
  updateTicketStatus,
  listActiveSessions,
};
