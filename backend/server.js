import express from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import cors from "cors";
import bodyParser from "body-parser";

const app = express();
app.use(cors());
app.use(bodyParser.json());

// ✅ Connect MongoDB
mongoose
  .connect("mongodb://127.0.0.1:27017/invoicebuilder", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ MongoDB Error:", err));

// ===============================
// ✅ USER SCHEMA (for logged-in users)
// ===============================
const userSchema = new mongoose.Schema({
  firstName: String,
  lastName: String,
  email: { type: String, unique: true, sparse: true },
  password: String,
  templateName: { type: String, default: null }, // 👈 Template stored directly here
});

const User = mongoose.model("User", userSchema);

// ===============================
// ✅ TEMPLATE SCHEMA (only for guest users)
// ===============================
const templateSchema = new mongoose.Schema({
  userEmail: { type: String, default: "guest" },
  templateName: String,
  createdAt: { type: Date, default: Date.now },
});

const Template = mongoose.model("Template", templateSchema);

// ===============================
// ✅ SIGNUP
// ===============================
app.post("/api/signup", async (req, res) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser)
      return res.status(400).json({ message: "User already exists" });

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      firstName,
      lastName,
      email,
      password: hashedPassword,
    });

    await newUser.save();
    res.status(201).json({ message: "User created successfully" });
  } catch (error) {
    res.status(500).json({ message: "Signup failed", error });
  }
});

// ===============================
// ✅ LOGIN
// ===============================
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user) return res.status(400).json({ message: "User not found" });

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid)
      return res.status(401).json({ message: "Invalid credentials" });

    res.json({
      message: "Login successful",
      user: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        templateName: user.templateName || null,
        isGuest: false,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Login failed", error });
  }
});

// ===============================
// ✅ SAVE OR UPDATE TEMPLATE (updated version)
// ===============================
app.post("/api/template", async (req, res) => {
  try {
    const { userEmail, templateName } = req.body;

    if (!userEmail || !templateName)
      return res.status(400).json({ message: "Missing data" });

    // 🔹 GUEST USER LOGIC
    if (userEmail === "guest") {
      const updatedGuestTemplate = await Template.findOneAndUpdate(
        { userEmail: "guest" }, // Always update the same guest record
        { templateName, createdAt: new Date() },
        { upsert: true, new: true }
      );

      return res.status(200).json({
        message: "Guest template updated successfully",
        templateName: updatedGuestTemplate.templateName,
      });
    }

    // 🔹 LOGGED-IN USER LOGIC
    const updatedUser = await User.findOneAndUpdate(
      { email: userEmail }, // Find user by email
      { templateName }, // Only update template field
      { new: true } // Return updated user
    );

    if (!updatedUser)
      return res.status(404).json({ message: "User not found" });

    return res.status(200).json({
      message: "Template updated in user profile successfully",
      templateName: updatedUser.templateName,
    });
  } catch (error) {
    console.error("❌ Template save error:", error);
    res.status(500).json({ message: "Failed to save template", error });
  }
});

// ===============================
// ✅ GET TEMPLATE (for both guest and user)
// ===============================
app.get("/api/template/:email", async (req, res) => {
  try {
    const { email } = req.params;

    if (email === "guest") {
      const guestTemplate = await Template.findOne({ userEmail: "guest" });
      return res.json({
        templateName: guestTemplate?.templateName || null,
        isGuest: true,
      });
    }

    const user = await User.findOne({ email });
    if (!user)
      return res.status(404).json({ message: "User not found" });

    return res.json({
      templateName: user.templateName || null,
      isGuest: false,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load template", error });
  }
});

// ===============================
// ✅ START SERVER
// ===============================
const PORT = 5000;
app.listen(PORT, () =>
  console.log(`🚀 Server running at http://localhost:${PORT}`)
);
