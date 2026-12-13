// Binary data, standards and RFC boundaries.
var { describe, it } = require('node:test');
var assert = require('assert');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// The android arm64 CI runs the bionic binary under qemu emulation, where the
// timing sanity checks below need a much looser bound than on the desktop
// runners (1000 iterator steps measure ~170ms there instead of a few ms).
const isAndroidArm64 = process.platform === 'android' && process.arch === 'arm64';

// FormData API Tests

describe("binary standards", () => {
    describe("Binary data handling", () => {
        it("FormData constructor - binary data handling", async () => {
            const boundary = "----BinaryTest";

            // Create binary data (non-text content) - avoid CR/LF in test data
            const binaryData = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x08, 0x09, 0x1A, 0x0B]); // Modified PNG-like header

            // Assemble multipart content in stages to avoid UTF-8 encoding issues
            const headerPart = [
                `------BinaryTest`,
                `Content-Disposition: form-data; name="description"`,
                ``,
                `Binary file upload`,
                `------BinaryTest`,
                `Content-Disposition: form-data; name="binaryfile"; filename="test.png"`,
                `Content-Type: image/png`,
                `Content-Transfer-Encoding: binary`,
                ``,
                ``
            ].join('\r\n');

            const footerPart = [
                ``,
                `------BinaryTest--`,
                ``
            ].join('\r\n');

            // Create buffers for each part
            const headerBuffer = new Buffer(headerPart);
            const binaryBuffer = new Buffer(binaryData);
            const footerBuffer = new Buffer(footerPart);

            // Combine all parts into a single buffer
            const totalLength = headerBuffer.length + binaryBuffer.length + footerBuffer.length;
            const buffer = new Buffer(totalLength);
            let offset = 0;

            headerBuffer.copy(buffer, offset);
            offset += headerBuffer.length;

            binaryBuffer.copy(buffer, offset);
            offset += binaryBuffer.length;

            footerBuffer.copy(buffer, offset);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            // Text field should work normally
            assert.strictEqual(formData.get('description'), 'Binary file upload');

            // Binary file should be properly handled
            const file = formData.get('binaryfile');
            assert.strictEqual(file instanceof File, true);
            assert.strictEqual(file.name, 'test.png');
            assert.strictEqual(file.type, 'image/png');

            // File size should match the binary data length - this tests if implementation follows spec
            assert.strictEqual(file.size, binaryData.length, 'File size should match original binary data length');

            // Verify binary content integrity
            const arrayBufferPromise = file.arrayBuffer();
            const arrayBuffer = await arrayBufferPromise;
            const parsedBytes = new Uint8Array(arrayBuffer);

            // Check that all bytes match exactly
            assert.strictEqual(parsedBytes.length, binaryData.length, 'Parsed data length should match original');
            for (let i = 0; i < binaryData.length; i++) {
                assert.strictEqual(parsedBytes[i], binaryData[i], `Byte ${i} should match original`);
            }
        });

        it("FormData constructor - Content-Transfer-Encoding is parsed but binary is default", () => {
            const boundary = "----EncodingTest";

            // Use precise binary content for testing
            const binaryData = new Uint8Array([0x00, 0x01, 0x02, 0xFF, 0xFE]);

            // Assemble multipart content in stages to avoid UTF-8 encoding issues
            const headerPart1 = [
                `------EncodingTest`,
                `Content-Disposition: form-data; name="file1"; filename="binary.dat"`,
                `Content-Type: application/octet-stream`,
                `Content-Transfer-Encoding: binary`,
                ``,
                ``
            ].join('\r\n');

            const middlePart = [
                ``,
                `------EncodingTest`,
                `Content-Disposition: form-data; name="file2"; filename="no-encoding.dat"`,
                `Content-Type: application/octet-stream`,
                ``,
                ``
            ].join('\r\n');

            const footerPart = [
                ``,
                `------EncodingTest--`,
                ``
            ].join('\r\n');

            // Create buffers for each part
            const headerBuffer1 = new Buffer(headerPart1);
            const binaryBuffer1 = new Buffer(binaryData);
            const middleBuffer = new Buffer(middlePart);
            const binaryBuffer2 = new Buffer(binaryData);
            const footerBuffer = new Buffer(footerPart);

            // Combine all parts into a single buffer
            const totalLength = headerBuffer1.length + binaryBuffer1.length +
                middleBuffer.length + binaryBuffer2.length + footerBuffer.length;
            const buffer = new Buffer(totalLength);
            let offset = 0;

            headerBuffer1.copy(buffer, offset);
            offset += headerBuffer1.length;

            binaryBuffer1.copy(buffer, offset);
            offset += binaryBuffer1.length;

            middleBuffer.copy(buffer, offset);
            offset += middleBuffer.length;

            binaryBuffer2.copy(buffer, offset);
            offset += binaryBuffer2.length;

            footerBuffer.copy(buffer, offset);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            const file1 = formData.get('file1');
            const file2 = formData.get('file2');

            // Both files should be handled identically (binary by default)
            assert.strictEqual(file1 instanceof File, true);
            assert.strictEqual(file2 instanceof File, true);

            // Both should have same size regardless of encoding header
            assert.strictEqual(file1.size, file2.size, 'Files should have same size regardless of Content-Transfer-Encoding header');

            // Size should match original data - this tests spec compliance
            assert.strictEqual(file1.size, binaryData.length, 'File size should match original binary data length');

            // Content-Transfer-Encoding doesn't affect the result since we only support binary
            assert.strictEqual(file1.name, 'binary.dat');
            assert.strictEqual(file2.name, 'no-encoding.dat');
        });
    });

    // Multipart Encoding-Decoding Round-trip Tests
    describe("Multipart encoding-decoding round-trip validation", () => {
        it("FormData encode-decode round-trip - text fields only", () => {
            const originalFormData = new FormData();
            originalFormData.append('name', 'John Doe');
            originalFormData.append('email', 'john@example.com');
            originalFormData.append('message', 'Hello world with special chars: 中文 🌟 "quotes" & symbols!');
            originalFormData.append('tags', 'tag1');
            originalFormData.append('tags', 'tag2');
            originalFormData.append('empty_field', '');
            originalFormData.append('whitespace_field', '   ');

            // Encode to multipart
            const encoded = originalFormData.encode('multipart/form-data');
            assert.strictEqual(encoded instanceof Blob, true);

            // Extract boundary from encoded data
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            assert.ok(boundaryMatch, 'Should find boundary in encoded data');
            const boundary = boundaryMatch[0];

            // Parse back from encoded data
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify all fields are preserved exactly
            assert.strictEqual(parsedFormData.get('name'), 'John Doe');
            assert.strictEqual(parsedFormData.get('email'), 'john@example.com');
            assert.strictEqual(parsedFormData.get('message'), 'Hello world with special chars: 中文 🌟 "quotes" & symbols!');
            assert.deepStrictEqual(parsedFormData.getAll('tags'), ['tag1', 'tag2']);
            assert.strictEqual(parsedFormData.get('empty_field'), '');
            assert.strictEqual(parsedFormData.get('whitespace_field'), '   ');
        });

        it("FormData encode-decode round-trip - mixed text and files", () => {
            const originalFormData = new FormData();

            // Test data with various content types
            const textContent = 'Text file with unicode: 这是一个测试文件 📄';
            const binaryContent = new Uint8Array([0, 1, 2, 255, 254, 128, 127]);
            const jsonContent = '{"name": "测试", "value": 123, "array": [1, 2, 3]}';

            const textBlob = new Blob([textContent], { type: 'text/plain' });
            const binaryBlob = new Blob([binaryContent], { type: 'application/octet-stream' });
            const jsonBlob = new Blob([jsonContent], { type: 'application/json' });

            originalFormData.append('description', 'Mixed content test with unicode: 混合内容测试');
            originalFormData.append('text_file', textBlob, 'text_文档.txt');
            originalFormData.append('binary_file', binaryBlob, 'binary.dat');
            originalFormData.append('json_file', jsonBlob, 'data.json');
            originalFormData.append('category', 'testing');

            // Encode to multipart
            const encoded = originalFormData.encode('multipart/form-data');

            // Extract boundary for parsing
            const encodedStr = encoded.textSync(); // Use textSync to get content as string
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            assert.ok(boundaryMatch, 'Should find boundary in encoded data');
            const boundary = boundaryMatch[0];

            // Parse back the encoded data
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify text fields
            assert.strictEqual(parsedFormData.get('description'), 'Mixed content test with unicode: 混合内容测试');
            assert.strictEqual(parsedFormData.get('category'), 'testing');

            // Verify text file
            const parsedTextFile = parsedFormData.get('text_file');
            assert.strictEqual(parsedTextFile instanceof File, true);
            assert.strictEqual(parsedTextFile.name, 'text_文档.txt');
            assert.strictEqual(parsedTextFile.type, 'text/plain');
            assert.strictEqual(parsedTextFile.size, textBlob.size);

            // Verify binary file
            const parsedBinaryFile = parsedFormData.get('binary_file');
            assert.strictEqual(parsedBinaryFile instanceof File, true);
            assert.strictEqual(parsedBinaryFile.name, 'binary.dat');
            assert.strictEqual(parsedBinaryFile.type, 'application/octet-stream');
            assert.strictEqual(parsedBinaryFile.size, binaryBlob.size);

            // Verify JSON file
            const parsedJsonFile = parsedFormData.get('json_file');
            assert.strictEqual(parsedJsonFile instanceof File, true);
            assert.strictEqual(parsedJsonFile.name, 'data.json');
            assert.strictEqual(parsedJsonFile.type, 'application/json');
            assert.strictEqual(parsedJsonFile.size, jsonBlob.size);
        });

        it("FormData encode-decode round-trip - custom boundary preservation", () => {
            const originalFormData = new FormData();
            const fileContent = 'File content for boundary test';
            const blob = new Blob([fileContent], { type: 'text/plain' });

            originalFormData.append('field1', 'value1');
            originalFormData.append('test_file', blob, 'test.txt');
            originalFormData.append('field2', 'value2');

            // Use custom boundary
            const customBoundary = 'CustomTestBoundary123';
            const encoded = originalFormData.encode(`multipart/form-data; boundary=${customBoundary}`);

            // Verify custom boundary is used
            const encodedStr = encoded.textSync();
            assert.ok(encodedStr.includes(`--${customBoundary}\r\n`));
            assert.ok(encodedStr.includes(`--${customBoundary}--\r\n`));

            // Parse back using custom boundary
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${customBoundary}`);

            // Verify all data is preserved
            assert.strictEqual(parsedFormData.get('field1'), 'value1');
            assert.strictEqual(parsedFormData.get('field2'), 'value2');

            const parsedFile = parsedFormData.get('test_file');
            assert.strictEqual(parsedFile instanceof File, true);
            assert.strictEqual(parsedFile.name, 'test.txt');
            assert.strictEqual(parsedFile.type, 'text/plain');
            assert.strictEqual(parsedFile.size, fileContent.length);
        });

        it("FormData encode-decode round-trip - field order preservation", () => {
            const originalFormData = new FormData();
            const blob1 = new Blob(['file1 content'], { type: 'text/plain' });
            const blob2 = new Blob(['file2 content'], { type: 'text/plain' });

            // Add fields in specific order
            originalFormData.append('third_field', 'value3');
            originalFormData.append('first_field', 'value1');
            originalFormData.append('file1', blob1, 'file1.txt');
            originalFormData.append('second_field', 'value2');
            originalFormData.append('file2', blob2, 'file2.txt');

            // Encode and decode
            const encoded = originalFormData.encode('multipart/form-data');
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            const boundary = boundaryMatch[0];

            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify field order is preserved by checking entries
            const originalEntries = Array.from(originalFormData.entries());
            const parsedEntries = Array.from(parsedFormData.entries());

            assert.strictEqual(parsedEntries.length, originalEntries.length);

            // Check that field names are in the same order
            for (let i = 0; i < originalEntries.length; i++) {
                assert.strictEqual(parsedEntries[i][0], originalEntries[i][0]);

                // For text fields, values should match exactly
                if (typeof originalEntries[i][1] === 'string') {
                    assert.strictEqual(parsedEntries[i][1], originalEntries[i][1]);
                } else {
                    // For file fields, verify they are File instances
                    assert.strictEqual(parsedEntries[i][1] instanceof File, true);
                    assert.strictEqual(originalEntries[i][1] instanceof File, true);
                }
            }
        });

        it("FormData encode-decode round-trip - special field names", () => {
            const originalFormData = new FormData();
            const blob = new Blob(['test content'], { type: 'text/plain' });

            // Test various special characters in field names
            originalFormData.append('normal_field', 'normal value');
            originalFormData.append('field with spaces', 'spaces value');
            originalFormData.append('field[array]', 'array value');
            originalFormData.append('field.nested', 'nested value');
            originalFormData.append('field+plus', 'plus value');
            originalFormData.append('field-dash', 'dash value');
            originalFormData.append('field_underscore', 'underscore value');
            originalFormData.append('🌟unicode_field', 'unicode value');
            originalFormData.append('field_quotes', 'quotes value');
            originalFormData.append('special_file', blob, 'special_文件.txt');

            // Encode and decode
            const encoded = originalFormData.encode('multipart/form-data');
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            const boundary = boundaryMatch[0];

            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify all field names are preserved exactly
            assert.strictEqual(parsedFormData.get('normal_field'), 'normal value');
            assert.strictEqual(parsedFormData.get('field with spaces'), 'spaces value');
            assert.strictEqual(parsedFormData.get('field[array]'), 'array value');
            assert.strictEqual(parsedFormData.get('field.nested'), 'nested value');
            assert.strictEqual(parsedFormData.get('field+plus'), 'plus value');
            assert.strictEqual(parsedFormData.get('field-dash'), 'dash value');
            assert.strictEqual(parsedFormData.get('field_underscore'), 'underscore value');
            assert.strictEqual(parsedFormData.get('🌟unicode_field'), 'unicode value');
            assert.strictEqual(parsedFormData.get('field_quotes'), 'quotes value');

            const parsedFile = parsedFormData.get('special_file');
            assert.strictEqual(parsedFile instanceof File, true);
            assert.strictEqual(parsedFile.name, 'special_文件.txt');
        });

        it("FormData encode-decode round-trip - large data handling", () => {
            const originalFormData = new FormData();

            // Create large text and binary data
            const largeText = 'A'.repeat(50000) + '中文' + 'B'.repeat(50000); // 100KB+ with unicode
            const largeBinary = new Uint8Array(100000);
            for (let i = 0; i < largeBinary.length; i++) {
                largeBinary[i] = i % 256;
            }

            const textBlob = new Blob([largeText], { type: 'text/plain' });
            const binaryBlob = new Blob([largeBinary], { type: 'application/octet-stream' });

            originalFormData.append('description', 'Large data test');
            originalFormData.append('large_text_file', textBlob, 'large.txt');
            originalFormData.append('large_binary_file', binaryBlob, 'large.bin');

            // Encode and decode
            const encoded = originalFormData.encode('multipart/form-data');
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            const boundary = boundaryMatch[0];

            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify description field
            assert.strictEqual(parsedFormData.get('description'), 'Large data test');

            // Verify large text file
            const parsedTextFile = parsedFormData.get('large_text_file');
            assert.strictEqual(parsedTextFile instanceof File, true);
            assert.strictEqual(parsedTextFile.name, 'large.txt');
            assert.strictEqual(parsedTextFile.type, 'text/plain');
            assert.strictEqual(parsedTextFile.size, textBlob.size);

            // Verify large binary file
            const parsedBinaryFile = parsedFormData.get('large_binary_file');
            assert.strictEqual(parsedBinaryFile instanceof File, true);
            assert.strictEqual(parsedBinaryFile.name, 'large.bin');
            assert.strictEqual(parsedBinaryFile.type, 'application/octet-stream');
            assert.strictEqual(parsedBinaryFile.size, binaryBlob.size);
        });

        it("FormData encode-decode round-trip - empty multipart", () => {
            const originalFormData = new FormData();

            // Encode empty FormData
            const encoded = originalFormData.encode('multipart/form-data');
            const encodedStr = encoded.textSync();

            // Should still have boundary structure
            assert.ok(encodedStr.includes('----formdata----'));

            // Extract boundary
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            const boundary = boundaryMatch[0];

            // Parse back
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Should be empty
            assert.strictEqual(Array.from(parsedFormData.entries()).length, 0);
        });
    });

    // RFC 2046 Boundary Edge Cases Analysis
    describe("RFC 2046 Boundary Edge Cases Analysis", () => {
        it("Quoted boundary values - should handle quotes", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: boundary values with special characters should be quoted
            const boundary = 'boundary:with:colons';
            const contentType = `multipart/form-data; boundary="${boundary}"`;

            const encoded = formData.encode(contentType);
            const result = encoded.textSync();

            // Should correctly parse quoted boundary and use it
            assert.ok(result.includes(`--${boundary}\r\n`),
                `Should use quoted boundary "${boundary}" in multipart delimiter`);
            assert.ok(result.includes(`--${boundary}--\r\n`),
                `Should use quoted boundary "${boundary}" in final delimiter`);
        });

        it("Boundary with spaces - RFC validation", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: spaces in boundary values are not allowed in the character set
            // Even when quoted, spaces make boundary invalid according to RFC character restrictions
            const boundary = 'boundary with spaces';
            const contentType = `multipart/form-data; boundary="${boundary}"`;

            const encoded = formData.encode(contentType);
            const result = encoded.textSync();

            // Should reject boundary with spaces and fall back to default
            assert.ok(!result.includes(`--${boundary}\r\n`),
                `Should reject boundary with spaces "${boundary}"`);
            assert.ok(result.includes('----formdata----'),
                `Should use default boundary when boundary contains invalid characters`);
        });

        it("Case insensitive boundary parameter name", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: parameter names should be case-insensitive
            const boundary = 'TestBoundary';
            const contentTypes = [
                `multipart/form-data; BOUNDARY=${boundary}`,
                `multipart/form-data; Boundary=${boundary}`,
                `multipart/form-data; BoUnDaRy=${boundary}`
            ];

            contentTypes.forEach((contentType, index) => {
                const encoded = formData.encode(contentType);
                const result = encoded.textSync();

                // Should parse case-insensitive parameter names correctly
                assert.ok(result.includes(`--${boundary}\r\n`),
                    `Case variant ${index + 1} (${contentType}) should parse boundary parameter correctly`);
                assert.ok(result.includes(`--${boundary}--\r\n`),
                    `Case variant ${index + 1} (${contentType}) should use boundary in final delimiter`);
            });
        });

        it("Whitespace around boundary parameter", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: whitespace around parameters should be handled
            const boundary = 'WhitespaceBoundary';
            const contentTypes = [
                `multipart/form-data; boundary = ${boundary}`,
                `multipart/form-data; boundary= ${boundary}`,
                `multipart/form-data; boundary =${boundary}`,
                `multipart/form-data;boundary=${boundary}` // no space after semicolon
            ];

            contentTypes.forEach((contentType, index) => {
                const encoded = formData.encode(contentType);
                const result = encoded.textSync();

                // Should handle whitespace around parameter correctly
                assert.ok(result.includes(`--${boundary}\r\n`),
                    `Whitespace variant ${index + 1} (${contentType}) should parse boundary with whitespace correctly`);
                assert.ok(result.includes(`--${boundary}--\r\n`),
                    `Whitespace variant ${index + 1} (${contentType}) should use boundary in final delimiter`);
            });
        });

        it("Parameter order variations", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: parameter order should not matter
            const boundary = 'OrderTestBoundary';
            const contentTypes = [
                `multipart/form-data; charset=utf-8; boundary=${boundary}`,
                `multipart/form-data; boundary=${boundary}; charset=utf-8`,
                `multipart/form-data; version=1.0; boundary=${boundary}; charset=utf-8`
            ];

            contentTypes.forEach((contentType, index) => {
                const encoded = formData.encode(contentType);
                const result = encoded.textSync();

                // Should parse boundary regardless of parameter order
                assert.ok(result.includes(`--${boundary}\r\n`),
                    `Parameter order ${index + 1} (${contentType}) should find boundary correctly`);
                assert.ok(result.includes(`--${boundary}--\r\n`),
                    `Parameter order ${index + 1} (${contentType}) should use boundary in final delimiter`);
            });
        });

        it("Empty boundary parameter - should fail gracefully", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: boundary must be 1-70 characters, empty should use default
            const contentTypes = [
                `multipart/form-data; boundary=`,
                `multipart/form-data; boundary=""`,
                `multipart/form-data; boundary=   ` // only spaces
            ];

            contentTypes.forEach((contentType, index) => {
                const encoded = formData.encode(contentType);
                const result = encoded.textSync();

                // Should fall back to default boundary when boundary is empty
                assert.ok(result.includes('----formdata----'),
                    `Empty boundary ${index + 1} (${contentType}) should use default boundary`);
                assert.ok(result.includes('----formdata----') && result.includes('--\r\n'),
                    `Empty boundary ${index + 1} should have valid multipart structure`);
            });
        });

        it("Boundary length limits - RFC allows up to 70 characters", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046: boundary must be 1-70 characters
            const validBoundary = 'a'.repeat(70); // exactly 70 characters (max allowed)
            const invalidBoundary = 'a'.repeat(71); // 71 characters (should be rejected)
            const validNamedBoundary = 'VeryLongBoundaryWith70CharactersExactlyToTestTheLimitSpecified'; // exactly 70

            // Test valid 70-character boundary
            const encoded1 = formData.encode(`multipart/form-data; boundary=${validBoundary}`);
            const result1 = encoded1.textSync();
            assert.ok(result1.includes(`--${validBoundary}\r\n`),
                'Should accept boundary with exactly 70 characters');
            assert.ok(result1.includes(`--${validBoundary}--\r\n`),
                'Should use 70-character boundary in final delimiter');

            // Test valid named boundary with 70 characters
            const encoded2 = formData.encode(`multipart/form-data; boundary=${validNamedBoundary}`);
            const result2 = encoded2.textSync();
            assert.ok(result2.includes(`--${validNamedBoundary}\r\n`),
                'Should accept valid 70-character named boundary');

            // Test invalid 71-character boundary should fall back to default
            const encoded3 = formData.encode(`multipart/form-data; boundary=${invalidBoundary}`);
            const result3 = encoded3.textSync();
            assert.ok(!result3.includes(`--${invalidBoundary}\r\n`),
                'Should reject boundary longer than 70 characters');
            // When boundary parsing fails, should use existing boundary or generate new default
            assert.ok(result3.includes('----formdata----') || result3.includes('--') && result3.includes('--\r\n'),
                'Should have valid multipart structure when boundary is too long');
        });

        it("RFC allowed special characters in boundary", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // RFC 2046 allows: DIGIT / ALPHA / "'" / "(" / ")" / "+" / "_" / "," / "-" / "." / "/" / ":" / "=" / "?"
            const boundaries = [
                "boundary'with'quotes",
                "boundary(with)parentheses",
                "boundary+with+plus",
                "boundary_with_underscore",
                "boundary,with,commas",
                "boundary.with.dots",
                "boundary/with/slashes",
                "boundary:with:colons",
                "boundary=with=equals",
                "boundary?with?questions"
            ];

            boundaries.forEach((boundary, index) => {
                const contentType = `multipart/form-data; boundary="${boundary}"`;

                const encoded = formData.encode(contentType);
                const result = encoded.textSync();

                // Should accept all RFC 2046 allowed special characters
                assert.ok(result.includes(`--${boundary}\r\n`),
                    `Should accept RFC allowed special characters in boundary: ${boundary}`);
                assert.ok(result.includes(`--${boundary}--\r\n`),
                    `Should use special character boundary in final delimiter: ${boundary}`);
            });
        });
    });

    describe("constructor and append argument validation", () => {
        it("should reject a value that is not a form data source", () => {
            assert.throws(() => new FormData(1), (e) => e.number === 20005);
        });

        it("should accept an empty field name, like the Web FormData API", () => {
            const form = new FormData();
            form.append('', 'v');
            assert.strictEqual(form.get(''), 'v');
            assert.deepStrictEqual(form.getAll(''), ['v']);
        });

        it("should keep the File name of an appended entry", () => {
            const form = new FormData();
            form.append('file', new File(['x'], 'файл.txt'));
            assert.strictEqual(form.get('file').constructor.name, 'File');
            assert.strictEqual(form.get('file').name, 'файл.txt');
        });

        it("should append and set a group of values", () => {
            const form = new FormData();
            form.append('list', ['a', 'b']);
            assert.deepStrictEqual(form.getAll('list'), ['a', 'b']);
            form.append('list', 'c');
            assert.deepStrictEqual(form.getAll('list'), ['a', 'b', 'c']);

            form.set('list', ['x', 'y']);
            assert.deepStrictEqual(form.getAll('list'), ['x', 'y']);
        });
    });

    describe("Case sensitivity", () => {
        it("keys stored with original case", () => {
            var fd = new FormData();
            fd.append("MyField", "value1");
            fd.append("myfield", "value2");

            // case-SENSITIVE: MyField and myfield are different entries
            assert.ok(fd.has("MyField"));
            assert.ok(fd.has("myfield"));
            assert.isFalse(fd.has("MYFIELD"));
        });

        it("get() is case-sensitive and returns first match", () => {
            var fd = new FormData();
            fd.append("Field", "first");
            fd.append("field", "second");

            assert.equal(fd.get("Field"), "first");
            assert.equal(fd.get("field"), "second");
            assert.isNull(fd.get("FIELD"));
        });

        it("set() only replaces exact-case match", () => {
            var fd = new FormData();
            fd.append("Name", "old");
            fd.append("name", "also-old");

            fd.set("Name", "updated");
            assert.equal(fd.get("Name"), "updated");
            assert.equal(fd.get("name"), "also-old");
        });

        it("delete() only removes exact-case match", () => {
            var fd = new FormData();
            fd.append("Field", "v1");
            fd.append("field", "v2");

            fd.delete("Field");
            assert.isFalse(fd.has("Field"));
            assert.ok(fd.has("field"));
        });

        it("keys/values/entries iterate in insertion order", () => {
            var fd = new FormData();
            fd.append("zoo", "z");
            fd.append("Apple", "a");
            fd.append("mango", "m");
            fd.append("Banana", "b");

            // FormData preserves insertion order (Fetch API spec)
            assert.deepEqual(Array.from(fd.keys()), ["zoo", "Apple", "mango", "Banana"]);
            assert.deepEqual(Array.from(fd.values()), ["z", "a", "m", "b"]);
        });
    });
});
