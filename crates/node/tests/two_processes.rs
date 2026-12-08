//! Two real processes edit offline, then converge over iroh. Needs a network interface.

use std::{
    io::{BufRead, BufReader},
    path::Path,
    process::{Child, Command, Stdio},
    time::Duration,
};

fn node(dir: &Path) -> Command {
    let mut c = Command::new(env!("CARGO_BIN_EXE_driftboard-node"));
    c.arg("--data").arg(dir);
    c
}

fn output(c: &mut Command) -> String {
    let out = c.output().unwrap();
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8(out.stdout).unwrap()
}

struct Kill(Child);

impl Drop for Kill {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
fn offline_edits_converge() {
    let (a, b) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
    output(node(a.path()).args(["put", "from_a", r#"{"x":1}"#]));
    output(node(b.path()).args(["put", "from_b", r#"{"x":2}"#]));

    let mut server = Kill(
        node(a.path())
            .arg("serve")
            .stdout(Stdio::piped())
            .spawn()
            .unwrap(),
    );
    let mut line = String::new();
    BufReader::new(server.0.stdout.take().unwrap())
        .read_line(&mut line)
        .unwrap();
    let ticket = line.trim().strip_prefix("ticket (secret): ").unwrap();

    output(node(b.path()).args(["join", ticket, "--once"]));
    // The server persists shortly after receiving.
    std::thread::sleep(Duration::from_secs(2));
    drop(server);

    let shown_a = output(node(a.path()).arg("show"));
    let shown_b = output(node(b.path()).arg("show"));
    assert_eq!(shown_a, shown_b);
    assert!(shown_a.contains("from_a") && shown_a.contains("from_b"));
}
