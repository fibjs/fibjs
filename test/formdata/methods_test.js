// append/set/encode/get/delete/iterator methods.
var { describe, it } = require('node:test');
var assert = require('assert');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// The android arm64 CI runs the bionic binary under qemu emulation, where the
// timing sanity checks below need a much looser bound than on the desktop
// runners (1000 iterator steps measure ~170ms there instead of a few ms).
const isAndroidArm64 = process.platform === 'android' && process.arch === 'arm64';

// FormData API Tests

describe("FormData API", () => {
    describe("append() method - Basic functionality", () => {
        it("FormData.append() - string values", () => {
            const formData = new FormData();

            formData.append('name', 'John');
            formData.append('email', 'john@example.com');

            assert.strictEqual(formData.get('name'), 'John');
            assert.strictEqual(formData.get('email'), 'john@example.com');
        });

        it("FormData.append() - multiple values same key", () => {
            const formData = new FormData();

            formData.append('hobby', 'reading');
            formData.append('hobby', 'swimming');
            formData.append('hobby', 'coding');

            const hobbies = formData.getAll('hobby');
            assert.deepStrictEqual(hobbies, ['reading', 'swimming', 'coding']);
        });

        it("FormData.append() - File/Blob values", () => {
            const formData = new FormData();
            const blob = new Blob(['file content'], { type: 'text/plain' });

            formData.append('file', blob);
            formData.append('file', blob, 'custom-filename.txt');

            const files = formData.getAll('file');
            assert.strictEqual(files.length, 2);
            assert.strictEqual(files[0] instanceof Blob, true);
            assert.strictEqual(files[1] instanceof Blob, true);
        });

        it("FormData.append() - number coercion", () => {
            const formData = new FormData();

            formData.append('age', 25);
            formData.append('price', 19.99);
            formData.append('count', 0);

            assert.strictEqual(formData.get('age'), '25');
            assert.strictEqual(formData.get('price'), '19.99');
            assert.strictEqual(formData.get('count'), '0');
        });

        it("FormData.append() - boolean coercion", () => {
            const formData = new FormData();

            formData.append('isActive', true);
            formData.append('isVisible', false);

            assert.strictEqual(formData.get('isActive'), 'true');
            assert.strictEqual(formData.get('isVisible'), 'false');
        });

        it("FormData.append() - null and undefined", () => {
            const formData = new FormData();

            formData.append('nullValue', null);
            formData.append('undefinedValue', undefined);

            assert.strictEqual(formData.get('nullValue'), 'null');
            assert.strictEqual(formData.get('undefinedValue'), 'undefined');
        });

        it("FormData.append() - special characters in names", () => {
            const formData = new FormData();

            formData.append('field[]', 'array-like');
            formData.append('field[0]', 'indexed');
            formData.append('field.nested', 'dot notation');
            formData.append('field with spaces', 'spaces');
            formData.append('🌟field', 'emoji');

            assert.strictEqual(formData.get('field[]'), 'array-like');
            assert.strictEqual(formData.get('field[0]'), 'indexed');
            assert.strictEqual(formData.get('field.nested'), 'dot notation');
            assert.strictEqual(formData.get('field with spaces'), 'spaces');
            assert.strictEqual(formData.get('🌟field'), 'emoji');
        });
    });

    // Set Method Tests
    describe("set() method - Basic functionality", () => {
        it("FormData.set() - replaces existing values", () => {
            const formData = new FormData();

            formData.append('name', 'John');
            formData.append('name', 'Jane');
            assert.deepStrictEqual(formData.getAll('name'), ['John', 'Jane']);

            formData.set('name', 'Bob');
            assert.deepStrictEqual(formData.getAll('name'), ['Bob']);
        });

        it("FormData.set() - creates new field", () => {
            const formData = new FormData();

            formData.set('newField', 'newValue');
            assert.strictEqual(formData.get('newField'), 'newValue');
        });

        it("FormData.set() - with File/Blob", () => {
            const formData = new FormData();
            const blob1 = new Blob(['content1'], { type: 'text/plain' });
            const blob2 = new Blob(['content2'], { type: 'text/plain' });

            formData.append('file', blob1);
            formData.append('file', blob2);
            assert.strictEqual(formData.getAll('file').length, 2);

            const newBlob = new Blob(['new content'], { type: 'text/plain' });
            formData.set('file', newBlob, 'replacement.txt');

            const files = formData.getAll('file');
            assert.strictEqual(files.length, 1);
            assert.strictEqual(files[0] instanceof Blob, true);
        });

        it("FormData.set() - File object without filename parameter", () => {
            const formData = new FormData();
            const file = new File(['test content'], 'original.txt', { type: 'text/plain' });
            const blob = new Blob(['test content'], { type: 'text/plain' });

            // Test with File object - should preserve original filename
            formData.set('file_object', file);
            const retrievedFile = formData.get('file_object');

            assert.strictEqual(retrievedFile instanceof File, true);
            assert.strictEqual(retrievedFile.name, 'original.txt');

            // Test with Blob object - should get default name
            formData.set('blob_object', blob);
            const retrievedBlob = formData.get('blob_object');

            assert.strictEqual(retrievedBlob instanceof File, true);
            assert.strictEqual(retrievedBlob.name, 'blob');

            // Test overriding with explicit filename
            formData.set('file_object', file, 'new_name.txt');
            const retrievedWithNewName = formData.get('file_object');

            assert.strictEqual(retrievedWithNewName.name, 'new_name.txt');
        });
    });

    // FormData.encode() Method Tests
    describe("encode() method - Basic functionality", () => {
        it("FormData.encode() - application/x-www-form-urlencoded (default)", () => {
            const formData = new FormData();
            formData.append('name', 'John Doe');
            formData.append('email', 'john@example.com');
            formData.append('age', '25');

            const encoded = formData.encode();

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            // Should be URL encoded format
            assert.ok(result.includes('name=John%20Doe'));
            assert.ok(result.includes('email=john%40example.com'));
            assert.ok(result.includes('age=25'));
            assert.ok(result.includes('&'));
        });

        it("FormData.encode() - explicit application/x-www-form-urlencoded", () => {
            const formData = new FormData();
            formData.append('field1', 'value with spaces');
            formData.append('field2', 'value+with+plus');
            formData.append('field3', 'value&with&ampersand');

            const encoded = formData.encode('application/x-www-form-urlencoded');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            assert.ok(result.includes('field1=value%20with%20spaces'));
            assert.ok(result.includes('field2=value%2Bwith%2Bplus'));
            assert.ok(result.includes('field3=value%26with%26ampersand'));
        });

        it("FormData.encode() - urlencoded alias", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            const encoded1 = formData.encode('urlencoded');
            const encoded2 = formData.encode('application/x-www-form-urlencoded');

            // Should produce same result
            assert.strictEqual(encoded1.textSync(), encoded2.textSync());
            assert.strictEqual(encoded1.textSync(), 'test=value');

            // Both should return Blobs with correct content-type
            assert.strictEqual(encoded1 instanceof Blob, true);
            assert.strictEqual(encoded2 instanceof Blob, true);
            assert.strictEqual(encoded1.type, 'application/x-www-form-urlencoded');
            assert.strictEqual(encoded2.type, 'application/x-www-form-urlencoded');
        });

        it("FormData.encode() - form-urlencoded alias", () => {
            const formData = new FormData();
            formData.append('key', 'test value');

            const encoded = formData.encode('form-urlencoded');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            assert.strictEqual(result, 'key=test%20value');
        });

        it("FormData.encode() - www-form-urlencoded alias", () => {
            const formData = new FormData();
            formData.append('param', 'test@value.com');

            const encoded = formData.encode('www-form-urlencoded');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            assert.strictEqual(result, 'param=test%40value.com');
        });

        it("FormData.encode() - multiple values for same key", () => {
            const formData = new FormData();
            formData.append('colors', 'red');
            formData.append('colors', 'green');
            formData.append('colors', 'blue');

            const encoded = formData.encode('application/x-www-form-urlencoded');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            // All values should be included
            assert.ok(result.includes('colors=red'));
            assert.ok(result.includes('colors=green'));
            assert.ok(result.includes('colors=blue'));
            // Should be separated by &
            const parts = result.split('&');
            assert.strictEqual(parts.length, 3);
        });

        it("FormData.encode() - special characters encoding", () => {
            const formData = new FormData();
            formData.append('unicode', '中文测试');
            formData.append('symbols', '!@#$%^&*()');
            formData.append('spaces', 'hello world');

            const encoded = formData.encode();

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            // Unicode should be properly encoded
            assert.ok(result.includes('unicode=%E4%B8%AD%E6%96%87%E6%B5%8B%E8%AF%95'));
            // Symbols should be encoded (following standard encodeURIComponent behavior)
            assert.ok(result.includes('symbols=!%40%23%24%25%5E%26*()'));
            // Spaces should be encoded as %20
            assert.ok(result.includes('spaces=hello%20world'));
        });

        it("FormData.encode() - empty values", () => {
            const formData = new FormData();
            formData.append('empty', '');
            formData.append('space', ' ');
            formData.append('normal', 'value');

            const encoded = formData.encode();

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            assert.ok(result.includes('empty='));
            assert.ok(result.includes('space=%20'));
            assert.ok(result.includes('normal=value'));
        });

        it("FormData.encode() - field name encoding", () => {
            const formData = new FormData();
            formData.append('field name', 'value');
            formData.append('field[0]', 'array-like');
            formData.append('field.nested', 'dot notation');

            const encoded = formData.encode();

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            assert.ok(result.includes('field%20name=value'));
            assert.ok(result.includes('field%5B0%5D=array-like'));
            assert.ok(result.includes('field.nested=dot%20notation'));
        });

        it("FormData.encode() - multipart/form-data basic encoding", () => {
            const formData = new FormData();
            formData.append('name', 'John Doe');
            formData.append('email', 'john@example.com');
            formData.append('age', '25');

            const encoded = formData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            const result = encoded.textSync();

            // Should contain multipart boundary markers
            assert.ok(result.includes('----formdata----'));
            assert.ok(result.includes('Content-Disposition: form-data'));

            // Should contain all field names and values
            assert.ok(result.includes('name="name"'));
            assert.ok(result.includes('John Doe'));
            assert.ok(result.includes('name="email"'));
            assert.ok(result.includes('john@example.com'));
            assert.ok(result.includes('name="age"'));
            assert.ok(result.includes('25'));

            // Should end with final boundary
            assert.ok(result.includes('--\r\n'));
        });

        it("FormData.encode() - multipart/form-data with custom boundary", () => {
            const formData = new FormData();
            formData.append('field1', 'value1');
            formData.append('field2', 'value2');

            const customBoundary = 'MyCustomBoundary123';
            const encoded = formData.encode(`multipart/form-data; boundary=${customBoundary}`);

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, `multipart/form-data; boundary=${customBoundary}`);

            const result = encoded.textSync();

            // Should use custom boundary
            assert.ok(result.includes(`--${customBoundary}`));
            assert.ok(result.includes(`--${customBoundary}--`));
            assert.ok(result.includes('field1'));
            assert.ok(result.includes('value1'));
            assert.ok(result.includes('field2'));
            assert.ok(result.includes('value2'));
        });

        it("FormData.encode() - multipart/form-data with file upload", () => {
            const originalFormData = new FormData();
            const fileContent = 'This is test file content with unicode: 测试文档 🚀';
            const blob = new Blob([fileContent], { type: 'text/plain' });

            originalFormData.append('description', 'File upload test');
            originalFormData.append('file', blob, 'test.txt');
            originalFormData.append('category', 'documents');

            // Encode to multipart
            const encoded = originalFormData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            // Extract boundary for parsing
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            assert.ok(boundaryMatch, 'Should find boundary in encoded data');
            const boundary = boundaryMatch[0];

            // Parse back the encoded data
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify text fields
            assert.strictEqual(parsedFormData.get('description'), 'File upload test');
            assert.strictEqual(parsedFormData.get('category'), 'documents');

            // Verify file field
            const parsedFile = parsedFormData.get('file');
            assert.strictEqual(parsedFile instanceof File, true);
            assert.strictEqual(parsedFile.name, 'test.txt');
            assert.strictEqual(parsedFile.type, 'text/plain');
            assert.strictEqual(parsedFile.size, blob.size);
        });

        it("FormData.encode() - multipart/form-data with multiple files", () => {
            const originalFormData = new FormData();
            const textContent = 'Text file content with unicode: 文本内容 📝';
            const jsonContent = '{"test": "json", "unicode": "测试"}';
            const textBlob = new Blob([textContent], { type: 'text/plain' });
            const jsonBlob = new Blob([jsonContent], { type: 'application/json' });

            originalFormData.append('title', 'Multiple Files Test');
            originalFormData.append('file1', textBlob, 'doc1.txt');
            originalFormData.append('file2', jsonBlob, 'data.json');

            // Encode to multipart
            const encoded = originalFormData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            // Extract boundary for parsing
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            assert.ok(boundaryMatch, 'Should find boundary in encoded data');
            const boundary = boundaryMatch[0];

            // Parse back the encoded data
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify title field
            assert.strictEqual(parsedFormData.get('title'), 'Multiple Files Test');

            // Verify first file
            const parsedFile1 = parsedFormData.get('file1');
            assert.strictEqual(parsedFile1 instanceof File, true);
            assert.strictEqual(parsedFile1.name, 'doc1.txt');
            assert.strictEqual(parsedFile1.type, 'text/plain');
            assert.strictEqual(parsedFile1.size, textBlob.size);

            // Verify second file
            const parsedFile2 = parsedFormData.get('file2');
            assert.strictEqual(parsedFile2 instanceof File, true);
            assert.strictEqual(parsedFile2.name, 'data.json');
            assert.strictEqual(parsedFile2.type, 'application/json');
            assert.strictEqual(parsedFile2.size, jsonBlob.size);
        });

        it("FormData.encode() - multipart/form-data with binary data", () => {
            const originalFormData = new FormData();
            // Create binary data with various byte values
            const binaryData = new Uint8Array([0, 1, 255, 128, 0x7F, 0xFF, 0x00]);
            const blob = new Blob([binaryData], { type: 'application/octet-stream' });

            originalFormData.append('description', 'Binary data test');
            originalFormData.append('binary_file', blob, 'binary.dat');

            // Encode to multipart
            const encoded = originalFormData.encode('multipart/form-data');

            // Should be a Blob instance with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            // Extract boundary from encoded data for parsing
            const encodedStr = encoded.textSync();
            const boundaryMatch = encodedStr.match(/----formdata----([a-f0-9]+)/);
            assert.ok(boundaryMatch, 'Should find boundary in encoded data');
            const boundary = boundaryMatch[0];

            // Parse back the encoded data
            const parsedFormData = new FormData(encoded, `multipart/form-data; boundary=${boundary}`);

            // Verify text field
            assert.strictEqual(parsedFormData.get('description'), 'Binary data test');

            // Verify binary file
            const parsedFile = parsedFormData.get('binary_file');
            assert.strictEqual(parsedFile instanceof File, true);
            assert.strictEqual(parsedFile.name, 'binary.dat');
            assert.strictEqual(parsedFile.type, 'application/octet-stream');
            assert.strictEqual(parsedFile.size, binaryData.length);
        });

        it("FormData.encode() - multipart/form-data with special characters in field names", () => {
            const formData = new FormData();
            formData.append('field with spaces', 'value1');
            formData.append('field[array]', 'value2');
            formData.append('field.nested', 'value3');
            formData.append('field+plus', 'value4');
            formData.append('🌟unicode', 'value5');

            const encoded = formData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            const result = encoded.textSync();

            // All field names should be preserved as-is in multipart encoding
            assert.ok(result.includes('name="field with spaces"'));
            assert.ok(result.includes('value1'));
            assert.ok(result.includes('name="field[array]"'));
            assert.ok(result.includes('value2'));
            assert.ok(result.includes('name="field.nested"'));
            assert.ok(result.includes('value3'));
            assert.ok(result.includes('name="field+plus"'));
            assert.ok(result.includes('value4'));
            assert.ok(result.includes('name="🌟unicode"'));
            assert.ok(result.includes('value5'));
        });

        it("FormData.encode() - multipart/form-data with special characters in values", () => {
            const formData = new FormData();
            formData.append('unicode', '中文测试 🌟');
            formData.append('newlines', 'Line 1\nLine 2\rLine 3\r\n');
            formData.append('quotes', '"quoted" and \'single\'');
            formData.append('symbols', '!@#$%^&*()');

            const encoded = formData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            const result = encoded.textSync();

            // Values are written as-is except for line break normalization (HTML spec)
            assert.ok(result.includes('中文测试 🌟'));
            assert.ok(result.includes('Line 1\r\nLine 2\r\nLine 3\r\n'));
            assert.ok(result.includes('"quoted" and \'single\''));
            assert.ok(result.includes('!@#$%^&*()'));
        });

        it("FormData.encode() - multipart/form-data with empty fields", () => {
            const formData = new FormData();
            formData.append('empty_field', '');
            formData.append('normal_field', 'normal value');
            formData.append('whitespace_field', '   ');

            const encoded = formData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            const result = encoded.textSync();

            // Empty and whitespace fields should be included
            assert.ok(result.includes('name="empty_field"'));
            assert.ok(result.includes('name="normal_field"'));
            assert.ok(result.includes('normal value'));
            assert.ok(result.includes('name="whitespace_field"'));
            assert.ok(result.includes('   '));
        });

        it("FormData.encode() - multipart/form-data with file without explicit type", () => {
            const formData = new FormData();
            const blob = new Blob(['unknown file content']); // No type specified

            formData.append('unknown_file', blob, 'unknown.dat');

            const encoded = formData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            const result = encoded.textSync();

            // Should default to application/octet-stream
            assert.ok(result.includes('name="unknown_file"'));
            assert.ok(result.includes('filename="unknown.dat"'));
            assert.ok(result.includes('Content-Type: application/octet-stream'));
            assert.ok(result.includes('unknown file content'));
        });

        it("FormData.encode() - multipart/form-data case insensitive content type", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // Different case variations should work
            const encoded1 = formData.encode('MULTIPART/FORM-DATA');
            const encoded2 = formData.encode('Multipart/Form-Data');
            const encoded3 = formData.encode('multipart/FORM-data');

            // All should return Blobs with correct content-type
            assert.strictEqual(encoded1 instanceof Blob, true);
            assert.strictEqual(encoded2 instanceof Blob, true);
            assert.strictEqual(encoded3 instanceof Blob, true);
            assert.ok(encoded1.type.startsWith('multipart/form-data; boundary='));
            assert.ok(encoded2.type.startsWith('multipart/form-data; boundary='));
            assert.ok(encoded3.type.startsWith('multipart/form-data; boundary='));

            // All should produce valid multipart output
            assert.ok(encoded1.textSync().includes('Content-Disposition: form-data'));
            assert.ok(encoded2.textSync().includes('Content-Disposition: form-data'));
            assert.ok(encoded3.textSync().includes('Content-Disposition: form-data'));
        });

        it("FormData.encode() - multipart/form-data order preservation", () => {
            const formData = new FormData();
            formData.append('third', 'value3');
            formData.append('first', 'value1');
            formData.append('second', 'value2');

            const encoded = formData.encode('multipart/form-data');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.ok(encoded.type.startsWith('multipart/form-data; boundary='));

            const result = encoded.textSync();

            // Fields should appear in the order they were added
            const thirdIndex = result.indexOf('name="third"');
            const firstIndex = result.indexOf('name="first"');
            const secondIndex = result.indexOf('name="second"');

            assert.ok(thirdIndex < firstIndex, 'third should come before first');
            assert.ok(firstIndex < secondIndex, 'first should come before second');
        });

        it("FormData.encode() - unsupported content type", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // Should throw error for unsupported types
            assert.throws(() => {
                formData.encode('text/plain');
            }, (err) => { console.log('PROBE@formdata#1386 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            assert.throws(() => {
                formData.encode('application/json');
            }, (err) => { console.log('PROBE@formdata#1390 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            assert.throws(() => {
                formData.encode('invalid-type');
            }, (err) => { console.log('PROBE@formdata#1394 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });
        });

        it("FormData.encode() - empty FormData", () => {
            const formData = new FormData();

            const encoded = formData.encode();

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            const result = encoded.textSync();

            // Should return empty string for empty FormData
            assert.strictEqual(result, '');
        });

        it("FormData.encode() - File objects should fail for urlencoded only", () => {
            const formData = new FormData();
            const blob = new Blob(['test content'], { type: 'text/plain' });
            formData.append('file', blob, 'test.txt');

            // Should throw error when trying to encode File objects as URL-encoded
            assert.throws(() => {
                formData.encode('application/x-www-form-urlencoded');
            }, (err) => { console.log('PROBE@formdata#1420 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            // But should work fine with multipart
            const encoded = formData.encode('multipart/form-data');
            assert.ok(encoded instanceof Blob);
            assert.ok(encoded.textSync().includes('filename="test.txt"'));
        });

        it("FormData.encode() - mixed string and File values", () => {
            const formData = new FormData();
            const blob = new Blob(['content'], { type: 'text/plain' });

            formData.append('text', 'value');
            formData.append('file', blob, 'test.txt');

            // Should throw error for URL-encoded due to File object presence
            assert.throws(() => {
                formData.encode('application/x-www-form-urlencoded');
            }, (err) => { console.log('PROBE@formdata#1438 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            // But should work fine with multipart
            const encoded = formData.encode('multipart/form-data');
            assert.ok(encoded instanceof Blob);
            const result = encoded.textSync();
            assert.ok(result.includes('name="text"'));
            assert.ok(result.includes('value'));
            assert.ok(result.includes('name="file"'));
            assert.ok(result.includes('filename="test.txt"'));
        });

        it("FormData.encode() - case insensitive content type", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // Different case variations should work
            const encoded1 = formData.encode('APPLICATION/X-WWW-FORM-URLENCODED');
            const encoded2 = formData.encode('Application/X-Www-Form-Urlencoded');
            const encoded3 = formData.encode('URLENCODED');

            // All should return Blobs with correct content-type
            assert.strictEqual(encoded1 instanceof Blob, true);
            assert.strictEqual(encoded2 instanceof Blob, true);
            assert.strictEqual(encoded3 instanceof Blob, true);
            assert.strictEqual(encoded1.type, 'application/x-www-form-urlencoded');
            assert.strictEqual(encoded2.type, 'application/x-www-form-urlencoded');
            assert.strictEqual(encoded3.type, 'application/x-www-form-urlencoded');

            assert.strictEqual(encoded1.textSync(), 'test=value');
            assert.strictEqual(encoded2.textSync(), 'test=value');
            assert.strictEqual(encoded3.textSync(), 'test=value');
        });

        it("FormData.encode() - content type with charset parameter", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // Should work with charset parameter
            const encoded = formData.encode('application/x-www-form-urlencoded; charset=UTF-8');

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');

            assert.strictEqual(encoded.textSync(), 'test=value');
        });

        it("FormData.encode() - long field values", () => {
            const formData = new FormData();
            const longValue = 'a'.repeat(1000);
            formData.append('longfield', longValue);

            const encoded = formData.encode();
            const result = encoded.textSync();

            // Should handle long values
            assert.ok(result.startsWith('longfield='));
            assert.ok(result.length > 1000);
        });

        it("FormData.encode() - preserve field order", () => {
            const formData = new FormData();
            formData.append('third', '3');
            formData.append('first', '1');
            formData.append('second', '2');

            const encoded = formData.encode();
            const result = encoded.textSync();

            // Should preserve the order fields were added
            const expectedOrder = 'third=3&first=1&second=2';
            assert.strictEqual(result, expectedOrder);
        });

        it("FormData.encode() - return Blob object", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            const encoded = formData.encode();

            // Should return a Blob object with correct content-type
            assert.strictEqual(encoded instanceof Blob, true);
            assert.strictEqual(encoded.type, 'application/x-www-form-urlencoded');
            assert.strictEqual(typeof encoded.textSync, 'function');
            assert.strictEqual(encoded.textSync(), 'test=value');
        });
    });

    // Boundary Property Tests
    describe("Boundary property tests", () => {
        it("Default boundary generation", () => {
            const formData = new FormData();
            formData.append('name', 'value');

            const encoded = formData.encode('multipart/form-data');
            const result = encoded.textSync();

            // Should have default boundary pattern
            assert.ok(result.includes('----formdata----'));

            // Boundary should be unique each time
            const formData2 = new FormData();
            formData2.append('name', 'value');
            const encoded2 = formData2.encode('multipart/form-data');

            // Extract boundaries
            const boundary1Match = result.match(/----formdata----[a-f0-9]+/);
            const boundary2Match = encoded2.textSync().match(/----formdata----[a-f0-9]+/);

            assert.ok(boundary1Match, 'First encoding should have boundary');
            assert.ok(boundary2Match, 'Second encoding should have boundary');
            assert.notStrictEqual(boundary1Match[0], boundary2Match[0], 'Boundaries should be unique');
        });

        it("Custom boundary in content type", () => {
            const formData = new FormData();
            formData.append('field1', 'value1');
            formData.append('field2', 'value2');

            const customBoundary = 'CustomBoundary123';
            const encoded = formData.encode(`multipart/form-data; boundary=${customBoundary}`);
            const result = encoded.textSync();

            // Should use the specified custom boundary
            assert.ok(result.includes(`--${customBoundary}\r\n`));
            assert.ok(result.includes(`--${customBoundary}--\r\n`));
            assert.ok(!result.includes('----formdata----')); // Should not use default boundary
        });

        it("Custom boundary with special characters", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            const specialBoundary = 'Boundary_With-Special.Characters123';
            const encoded = formData.encode(`multipart/form-data; boundary=${specialBoundary}`);
            const result = encoded.textSync();

            assert.ok(result.includes(`--${specialBoundary}\r\n`));
            assert.ok(result.includes(`--${specialBoundary}--\r\n`));
        });

        it("Boundary with numbers and hyphens", () => {
            const formData = new FormData();
            formData.append('data', 'test');

            const numericBoundary = '1234567890-ABCDEF-boundary';
            const encoded = formData.encode(`multipart/form-data; boundary=${numericBoundary}`);
            const result = encoded.textSync();

            assert.ok(result.includes(`--${numericBoundary}\r\n`));
            assert.ok(result.includes(`--${numericBoundary}--\r\n`));
        });

        it("Very long boundary", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            const longBoundary = 'a'.repeat(60) + 'boundary'; // 68 characters total
            const encoded = formData.encode(`multipart/form-data; boundary=${longBoundary}`);
            const result = encoded.textSync();

            assert.ok(result.includes(`--${longBoundary}\r\n`));
            assert.ok(result.includes(`--${longBoundary}--\r\n`));
        });

        it("Boundary without quotes in content type", () => {
            const formData = new FormData();
            formData.append('field', 'data');

            const simpleBoundary = 'SimpleBoundary';
            const encoded = formData.encode(`multipart/form-data; boundary=${simpleBoundary}`);
            const result = encoded.textSync();

            assert.ok(result.includes(`--${simpleBoundary}\r\n`));
            assert.ok(result.includes(`--${simpleBoundary}--\r\n`));
        });

        it("Boundary parameter case sensitivity", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            const testBoundary = 'TestBoundary';

            // Test lowercase boundary parameter (should work)
            const encoded = formData.encode(`multipart/form-data; boundary=${testBoundary}`);
            const result = encoded.textSync();
            assert.ok(result.includes(`--${testBoundary}\r\n`));
        });

        it("Multiple parameters with boundary", () => {
            const formData = new FormData();
            formData.append('data', 'test');

            const boundary = 'MultiParamBoundary';
            const encoded = formData.encode(`multipart/form-data; charset=utf-8; boundary=${boundary}`);
            const result = encoded.textSync();

            assert.ok(result.includes(`--${boundary}\r\n`));
            assert.ok(result.includes(`--${boundary}--\r\n`));
        });

        it("Boundary extraction and reuse in parsing", () => {
            const boundary = "TestBoundary123";
            const multipartContent = [
                `--${boundary}`,
                `Content-Disposition: form-data; name="field1"`,
                ``,
                `value1`,
                `--${boundary}`,
                `Content-Disposition: form-data; name="field2"`,
                ``,
                `value2`,
                `--${boundary}--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            // Verify parsing worked correctly
            assert.strictEqual(formData.get('field1'), 'value1');
            assert.strictEqual(formData.get('field2'), 'value2');
        });

        it("Missing boundary parameter uses default", () => {
            const formData = new FormData();
            formData.append('test', 'value');

            // Without boundary parameter, should use default
            const encoded = formData.encode('multipart/form-data');
            const result = encoded.textSync();

            assert.ok(result.includes('----formdata----'));
        });

        it("Boundary consistency in single encoding", () => {
            const formData = new FormData();
            formData.append('field1', 'value1');
            formData.append('field2', 'value2');
            formData.append('field3', 'value3');

            const encoded = formData.encode('multipart/form-data');
            const result = encoded.textSync();

            // Extract all boundary occurrences
            const boundaryMatches = result.match(/--[^\r\n]+/g);
            assert.ok(boundaryMatches && boundaryMatches.length >= 4); // 3 field separators + 1 final

            // All boundaries (except the final one) should be the same
            const normalBoundaries = boundaryMatches.slice(0, -1);
            const finalBoundary = boundaryMatches[boundaryMatches.length - 1];

            // Check all field separators use same boundary
            const firstBoundary = normalBoundaries[0];
            normalBoundaries.forEach(boundary => {
                assert.strictEqual(boundary, firstBoundary);
            });

            // Final boundary should be the same plus '--'
            assert.strictEqual(finalBoundary, firstBoundary + '--');
        });

        it("Boundary with file upload scenarios", () => {
            const formData = new FormData();
            const fileContent = 'Simple file content';
            const blob = new Blob([fileContent], { type: 'text/plain' });

            formData.append('description', 'File upload test');
            formData.append('file', blob, 'test.txt');

            const customBoundary = 'FileBoundary999';
            const encoded = formData.encode(`multipart/form-data; boundary=${customBoundary}`);
            const result = encoded.textSync();

            // Should use custom boundary consistently
            assert.ok(result.includes(`--${customBoundary}\r\n`));
            assert.ok(result.includes(`--${customBoundary}--\r\n`));
            assert.ok(result.includes(fileContent)); // File content should be preserved
        });
    });

    // Get and GetAll Methods Tests
    describe("get() and getAll() methods", () => {
        it("FormData.get() - returns first value", () => {
            const formData = new FormData();

            formData.append('field', 'value1');
            formData.append('field', 'value2');
            formData.append('field', 'value3');

            assert.strictEqual(formData.get('field'), 'value1');
        });

        it("FormData.get() - returns null for non-existent field", () => {
            const formData = new FormData();

            assert.strictEqual(formData.get('nonExistent'), null);
        });

        it("FormData.getAll() - returns all values", () => {
            const formData = new FormData();

            formData.append('colors', 'red');
            formData.append('colors', 'green');
            formData.append('colors', 'blue');

            const colors = formData.getAll('colors');
            assert.deepStrictEqual(colors, ['red', 'green', 'blue']);
        });

        it("FormData.getAll() - returns empty array for non-existent field", () => {
            const formData = new FormData();

            assert.deepStrictEqual(formData.getAll('nonExistent'), []);
        });

        it("FormData.get() - case sensitivity", () => {
            const formData = new FormData();

            formData.append('Name', 'John');

            assert.strictEqual(formData.get('Name'), 'John');
            assert.strictEqual(formData.get('name'), null);
            assert.strictEqual(formData.get('NAME'), null);
        });
    });

    // Delete and Has Methods Tests
    describe("delete() and has() methods", () => {
        it("FormData.delete() - removes all values", () => {
            const formData = new FormData();

            formData.append('field', 'value1');
            formData.append('field', 'value2');
            formData.append('other', 'otherValue');

            assert.strictEqual(formData.has('field'), true);
            formData.delete('field');
            assert.strictEqual(formData.has('field'), false);
            assert.deepStrictEqual(formData.getAll('field'), []);

            // Other fields should remain
            assert.strictEqual(formData.has('other'), true);
            assert.strictEqual(formData.get('other'), 'otherValue');
        });

        it("FormData.delete() - non-existent field", () => {
            const formData = new FormData();

            // Should not throw error
            formData.delete('nonExistent');
            assert.strictEqual(formData.has('nonExistent'), false);
        });

        it("FormData.has() - field existence", () => {
            const formData = new FormData();

            assert.strictEqual(formData.has('field'), false);

            formData.append('field', '');
            assert.strictEqual(formData.has('field'), true);

            formData.delete('field');
            assert.strictEqual(formData.has('field'), false);
        });

        it("FormData.has() - case sensitivity", () => {
            const formData = new FormData();

            formData.append('Field', 'value');

            assert.strictEqual(formData.has('Field'), true);
            assert.strictEqual(formData.has('field'), false);
            assert.strictEqual(formData.has('FIELD'), false);
        });
    });

    // Iterator Methods Tests
    describe("Iterator methods", () => {
        it("FormData.keys() - iterator", () => {
            const formData = new FormData();

            formData.append('a', '1');
            formData.append('b', '2');
            formData.append('a', '3');
            formData.append('c', '4');

            const keys = Array.from(formData.keys());
            assert.deepStrictEqual(keys, ['a', 'b', 'a', 'c']);
        });

        it("FormData.values() - iterator", () => {
            const formData = new FormData();

            formData.append('a', '1');
            formData.append('b', '2');
            formData.append('a', '3');

            const values = Array.from(formData.values());
            assert.deepStrictEqual(values, ['1', '2', '3']);
        });

        it("FormData.entries() - iterator", () => {
            const formData = new FormData();

            formData.append('name', 'John');
            formData.append('age', '25');
            formData.append('name', 'Jane');

            const entries = Array.from(formData.entries());
            assert.deepStrictEqual(entries, [
                ['name', 'John'],
                ['age', '25'],
                ['name', 'Jane']
            ]);
        });

        it("FormData.forEach() - iteration", () => {
            const formData = new FormData();

            formData.append('a', '1');
            formData.append('b', '2');
            formData.append('a', '3');

            const collected = [];
            formData.forEach((value, key, form) => {
                collected.push([key, value]);
                assert.strictEqual(form, formData);
            });

            assert.deepStrictEqual(collected, [
                ['a', '1'],
                ['b', '2'],
                ['a', '3']
            ]);
        });

        it("FormData - for...of iteration", () => {
            const formData = new FormData();

            formData.append('x', 'A');
            formData.append('y', 'B');
            formData.append('x', 'C');

            const entries = [];
            for (const [key, value] of formData) {
                entries.push([key, value]);
            }

            assert.deepStrictEqual(entries, [
                ['x', 'A'],
                ['y', 'B'],
                ['x', 'C']
            ]);
        });

        it("FormData.entries() - Symbol.iterator", () => {
            const formData = new FormData();

            formData.append('test', 'value');

            // FormData should be iterable
            assert.strictEqual(typeof formData[Symbol.iterator], 'function');

            if (!isFibjs) {
                assert.strictEqual(formData[Symbol.iterator], formData.entries);
            }
        });
    });
});
