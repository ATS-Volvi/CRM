import { Request, Response } from "express";
import { Activity, User, Lead } from "@nexus-crm/database";
import { checkRecordAccess } from "../services/handoffAccessService";
import { checkAndAutoAdvanceLead } from "../services/leadStageAutomationService";

export const getLeadActivities = async (req: Request, res: Response) => {
  try {
    const { leadId } = req.params;
    const { accountId, dealId, direction, limit } = req.query;
    const where: any = {};

    if (direction) {
      where.direction = direction;
    }

    if (leadId && leadId !== "all") {
      where.leadId = leadId;
      try {
        const { syncInboundWhatsAppMessages } = require("../services/whatsappService");
        await syncInboundWhatsAppMessages(leadId);
      } catch (syncErr: any) {}
    } else if (accountId) {
      where.customerId = accountId;
    } else if (dealId) {
      where.dealId = dealId;
    }

    const activities = await Activity.findAll({ 
      where,
      include: [
        { model: User, as: "createdBy", attributes: ["id", "name", "email", "role"] },
        { model: Lead, as: "lead", attributes: ["id", "firstName", "lastName", "company", "phone", "email"] }
      ],
      order: [
        ['pinned', 'DESC'],
        ['createdAt', 'DESC']
      ],
      limit: limit ? Math.min(Number(limit), 100) : 50
    });
    res.json(activities);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const createActivity = async (req: Request, res: Response) => {
  try {
    const leadId = req.params.leadId || req.body.leadId || (req.body.entityType === "LEAD" ? req.body.entityId : null);
    const dealIdParam = req.body.dealId || (req.body.entityType === "DEAL" ? req.body.entityId : null);
    const {
      accountId,
      customerId,
      dealId,
      type,
      title,
      notes,
      duration,
      outcome,
      mentioned_user_ids,
      pinned,
      dueDate,
      priority,
      isCompleted,
      direction
    } = req.body;
    const userId = (req as any).user?.id || "mock-user";
    const userRole = (req as any).user?.role;

    if (leadId || dealId) {
      const access = await checkRecordAccess(userId, userRole, { leadId, dealId });
      if (!access.canWrite) {
        return res.status(403).json({
          error: access.reason || "Handed off — view only. This record has been reassigned to another representative.",
          isViewOnly: true
        });
      }
    }

    // Validate tasks have a due date
    if (type === "task" && !dueDate) {
      return res.status(400).json({ error: "Tasks must have a due date." });
    }

    const targetCustomerId = accountId || customerId || null;

    const activity = await Activity.create({
      id: require('crypto').randomUUID(),
      leadId: leadId || null,
      dealId: dealId || dealIdParam || null,
      customerId: targetCustomerId,
      type: type || "note",
      notes: notes || title || "",
      duration: duration || null,
      outcome: outcome || null,
      mentioned_user_ids: mentioned_user_ids ? JSON.stringify(mentioned_user_ids) : "[]",
      pinned: pinned || false,
      createdById: userId,
      dueDate: dueDate || null,
      priority: priority || null,
      isCompleted: isCompleted || false,
      direction: direction || "internal"
    });

    if (leadId && type !== "stage_change") {
      await checkAndAutoAdvanceLead(String(leadId), { userId });
    }

    res.status(201).json(activity);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const togglePinActivity = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const activity: any = await Activity.findByPk(id);
    if (!activity) return res.status(404).json({ error: "Activity not found" });

    if (activity.leadId || activity.dealId) {
      const access = await checkRecordAccess((req as any).user?.id, (req as any).user?.role, { leadId: activity.leadId, dealId: activity.dealId });
      if (!access.canWrite) {
        return res.status(403).json({
          error: access.reason || "Handed off — view only.",
          isViewOnly: true
        });
      }
    }

    activity.pinned = !activity.pinned;
    await activity.save();
    
    res.json(activity);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const completeTask = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const task: any = await Activity.findByPk(id as string);
    if (!task) return res.status(404).json({ error: "Task not found" });
    if (task.type !== "task") {
      return res.status(400).json({ error: "This activity is not a task" });
    }

    if (task.leadId || task.dealId) {
      const access = await checkRecordAccess((req as any).user?.id, (req as any).user?.role, { leadId: task.leadId, dealId: task.dealId });
      if (!access.canWrite) {
        return res.status(403).json({
          error: access.reason || "Handed off — view only.",
          isViewOnly: true
        });
      }
    }

    await task.update({ isCompleted: true });
    res.json(task);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getOverdueTasks = async (req: Request, res: Response) => {
  try {
    const { Op } = require("sequelize");
    const overdue = await Activity.findAll({
      where: {
        type: "task",
        isCompleted: false,
        dueDate: {
          [Op.lt]: new Date()
        }
      },
      order: [["dueDate", "ASC"]]
    });
    res.json(overdue);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

