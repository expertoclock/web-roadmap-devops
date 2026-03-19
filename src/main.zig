const std = @import("std");
const net = std.net;
const fs = std.fs;

pub fn main() !void {
    // 1. Listen on port 80
    const addr = try net.Address.parseIp4("0.0.0.0", 80);
    var server = try addr.listen(.{ .reuse_address = true });
    std.debug.print("Static File Server running on port 80...\n", .{});

    // 2. Accept connections
    // FIXED: Use an infinite loop and catch errors explicitly
    while (true) {
        const conn = server.accept() catch |err| {
            std.debug.print("Connection accept error: {}\n", .{err});
            continue;
        };

        // Handle the connection
        handleConnection(conn) catch |err| {
            std.debug.print("Request handling error: {}\n", .{err});
        };
    }
}

fn handleConnection(conn: net.Server.Connection) !void {
    defer conn.stream.close();

    // Buffer for the HTTP request (4KB is enough for simple headers)
    var buffer: [4096]u8 = undefined;
    const bytes_read = try conn.stream.read(&buffer);
    if (bytes_read == 0) return;
    const request = buffer[0..bytes_read];

    // 3. Parse the Request Line (e.g., "GET /style.css HTTP/1.1")
    var it = std.mem.tokenizeAny(u8, request, " \r\n");

    // First token is Method (GET)
    const method = it.next() orelse return;
    if (!std.mem.eql(u8, method, "GET")) return;

    // Second token is Path (e.g., "/" or "/style.css")
    var path = it.next() orelse return;

    // 4. Router Logic
    // If path is "/", serve "index.html"
    if (std.mem.eql(u8, path, "/")) {
        path = "/index.html";
    }

    // Remove leading slash for file system lookup (e.g. "/style.css" -> "style.css")
    if (path.len > 0 and path[0] == '/') {
        path = path[1..];
    }

    // 5. Serve the File
    serveFile(conn.stream, path) catch {
        const not_found = "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n404 - File Not Found";
        _ = try conn.stream.write(not_found);
    };
}

fn serveFile(stream: net.Stream, path: []const u8) !void {
    // Open the file from current working directory
    // (In Docker, WORKDIR is /public, so it finds files there)
    const file = try fs.cwd().openFile(path, .{});
    defer file.close();

    const stat = try file.stat();
    const file_size = stat.size;

    // Determine Content-Type
    const mime_type = if (std.mem.endsWith(u8, path, ".html")) "text/html"
    else if (std.mem.endsWith(u8, path, ".css")) "text/css"
    else if (std.mem.endsWith(u8, path, ".js")) "application/javascript"
    else if (std.mem.endsWith(u8, path, ".json")) "application/json"
    else "text/plain";

    // Write HTTP Headers
    var header_buf: [512]u8 = undefined;
    const header = try std.fmt.bufPrint(&header_buf,
        "HTTP/1.1 200 OK\r\n" ++
        "Content-Type: {s}\r\n" ++
        "Content-Length: {d}\r\n" ++
        "Connection: close\r\n" ++
        "\r\n",
        .{ mime_type, file_size }
    );
    try stream.writeAll(header);

    // Send the file content in chunks
    var copy_buf: [4096]u8 = undefined;
    while (true) {
        const n = try file.read(&copy_buf);
        if (n == 0) break;
        try stream.writeAll(copy_buf[0..n]);
    }
}
