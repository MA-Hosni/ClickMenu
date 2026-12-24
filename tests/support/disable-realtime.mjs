// Set before any disposable runner spawns children or loads application modules.
// Empty values also prevent dotenv from filling these fields from a local file.
// Only an isolated fixture with its own synthetic key and transport may opt in.
process.env.REALTIME_ENABLED = "false"
process.env.ABLY_API_KEY = ""
process.env.ABLY_CHANNEL_NAMESPACE = ""
