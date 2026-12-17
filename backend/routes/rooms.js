import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { readData, writeData } from "../services/storage.js";
import { getRooms } from "../services/rooms.js";
import { getSiteUrl } from "../services/urls.js";

export function registerRoomRoutes(app, adminApp) {
  app.get("/", (_req, res) => {
    res.render("glava", { rooms: getRooms() });
  });

  app.get("/about", (_req, res) => {
    res.redirect("/#about");
  });

  app.get("/rooms", (_req, res) => {
    res.redirect("/#rooms");
  });

  app.get("/rooms/:roomId", (req, res) => {
    const room = getRooms().find(({ id }) => id === req.params.roomId);
    if (!room) return res.status(404).send("Номер не найден");

    const usersById = new Map(readData("users").map((user) => [user.id, user]));
    const allReviews = readData("reviews");
    const latestByUserAndRoom = new Map();
    allReviews
      .filter((review) => review.roomId === room.id)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
      .forEach((review) => {
        const key = `${review.roomId}:${review.userId}`;
        if (!latestByUserAndRoom.has(key)) latestByUserAndRoom.set(key, review);
      });
    const reviews = [...latestByUserAndRoom.values()]
      .map((review) => {
        const author = usersById.get(review.userId);
        return {
          ...review,
          authorName: author?.name || "Пользователь",
          authorAvatar: author?.avatar || "",
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const ratingAverage = reviews.length
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0;
    const ownReview = req.user
      ? reviews.find((review) => review.userId === req.user.id)
      : null;

    res.render("nomer", {
      room,
      reviews,
      ratingAverage,
      reviewCreated: req.query.review === "created",
      reviewUpdated: req.query.review === "updated",
      ownReview,
    });
  });

  app.post("/rooms/:roomId/reviews", requireAuth, (req, res) => {
    if (req.user.role === "admin") {
      return res.status(403).send("Администратор не может оставлять отзывы");
    }

    const room = getRooms().find(({ id }) => id === req.params.roomId);
    if (!room) return res.status(404).send("Номер не найден");

    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || "").trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment || comment.length > 1000) {
      return res.status(400).send("Укажите оценку от 1 до 5 звёзд и комментарий до 1000 символов.");
    }

    let reviews = readData("reviews");
    const matchingReviews = reviews.filter(
      (review) => review.roomId === room.id && review.userId === req.user.id,
    );
    const existingReview = matchingReviews
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))[0];
    if (matchingReviews.length > 1 && existingReview) {
      reviews = reviews.filter((review) =>
        !(review.roomId === room.id &&
          review.userId === req.user.id &&
          review.id !== existingReview.id)
      );
    }
    if (existingReview) {
      existingReview.rating = rating;
      existingReview.comment = comment;
      existingReview.updatedAt = new Date().toISOString();
    } else {
      reviews.push({
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        roomId: room.id,
        userId: req.user.id,
        rating,
        comment,
        createdAt: new Date().toISOString(),
      });
    }
    writeData("reviews", reviews);
    res.redirect(`/rooms/${encodeURIComponent(room.id)}?review=${existingReview ? "updated" : "created"}#reviews`);
  });

  adminApp.post("/rooms/:roomId/reviews/:reviewId/delete", requireAdmin, (req, res) => {
    const room = getRooms().find(({ id }) => id === req.params.roomId);
    if (!room) return res.status(404).send("Номер не найден");

    const reviews = readData("reviews");
    const filtered = reviews.filter((review) =>
      !(review.id === req.params.reviewId && review.roomId === room.id)
    );
    if (filtered.length === reviews.length) {
      return res.status(404).send("Комментарий не найден");
    }

    writeData("reviews", filtered);
    res.redirect(`${getSiteUrl(req)}/rooms/${encodeURIComponent(room.id)}#reviews`);
  });
}
