import json, sys

if __name__ == "__main__":
    if sys.platform == "linux":
        import resource

        resource.setrlimit(resource.RLIMIT_CPU, (45, 50))
        resource.setrlimit(resource.RLIMIT_AS, (1024**3, 1024**3))
    from documents import parse

    output = parse("document" + sys.argv[1], sys.stdin.buffer.read())
    sys.stdout.buffer.write(json.dumps(output, ensure_ascii=True).encode())
