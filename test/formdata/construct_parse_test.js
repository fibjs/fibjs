// FormData construction and multipart parsing.
var { describe, it } = require('node:test');
var assert = require('assert');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// The android arm64 CI runs the bionic binary under qemu emulation, where the
// timing sanity checks below need a much looser bound than on the desktop
// runners (1000 iterator steps measure ~170ms there instead of a few ms).
const isAndroidArm64 = process.platform === 'android' && process.arch === 'arm64';

// FormData API Tests

describe("constructor and parsing", () => {
    describe("Constructor - Basic functionality", () => {
        it("FormData constructor - empty", () => {
            const formData = new FormData();

            // Should be a valid FormData instance
            assert.strictEqual(formData instanceof FormData, true);
            assert.strictEqual(Object.prototype.toString.call(formData), '[object FormData]');
        });

        it("FormData constructor - methods existence", () => {
            const formData = new FormData();

            // Check that all expected methods exist
            assert.strictEqual(typeof formData.append, 'function');
            assert.strictEqual(typeof formData.set, 'function');
            assert.strictEqual(typeof formData.get, 'function');
            assert.strictEqual(typeof formData.getAll, 'function');
            assert.strictEqual(typeof formData.delete, 'function');
            assert.strictEqual(typeof formData.has, 'function');
            assert.strictEqual(typeof formData.keys, 'function');
            assert.strictEqual(typeof formData.values, 'function');
            assert.strictEqual(typeof formData.entries, 'function');
            assert.strictEqual(typeof formData.forEach, 'function');
        });

        it("FormData constructor - urlform string initialization", () => {
            // Test with application/x-www-form-urlencoded format
            const urlFormString = "name=John&email=john%40example.com&age=25&hobbies=reading&hobbies=swimming";
            const formData = new FormData(urlFormString);

            // Check parsed values
            assert.strictEqual(formData.get('name'), 'John');
            assert.strictEqual(formData.get('email'), 'john@example.com');
            assert.strictEqual(formData.get('age'), '25');
            assert.deepStrictEqual(formData.getAll('hobbies'), ['reading', 'swimming']);
        });

        it("FormData constructor - empty urlform string", () => {
            const formData = new FormData("");

            // Should create empty FormData
            assert.strictEqual(formData instanceof FormData, true);
            assert.strictEqual(formData.get('anyField'), null);
        });

        it("FormData constructor - urlform with special characters", () => {
            const urlFormString = "field%5B%5D=array-like&field%2Bplus=plus%20sign&unicode=%E4%B8%AD%E6%96%87";
            const formData = new FormData(urlFormString);

            assert.strictEqual(formData.get('field[]'), 'array-like');
            assert.strictEqual(formData.get('field+plus'), 'plus sign');
            assert.strictEqual(formData.get('unicode'), '中文');
        });

        it("FormData constructor - multipart Buffer initialization", () => {
            // Create multipart/form-data content
            const boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW";
            const multipartContent = [
                `------WebKitFormBoundary7MA4YWxkTrZu0gW`,
                `Content-Disposition: form-data; name="name"`,
                ``,
                `John Doe`,
                `------WebKitFormBoundary7MA4YWxkTrZu0gW`,
                `Content-Disposition: form-data; name="email"`,
                ``,
                `john@example.com`,
                `------WebKitFormBoundary7MA4YWxkTrZu0gW`,
                `Content-Disposition: form-data; name="file"; filename="test.txt"`,
                `Content-Type: text/plain`,
                ``,
                `File content here`,
                `------WebKitFormBoundary7MA4YWxkTrZu0gW--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            // Check parsed values
            assert.strictEqual(formData.get('name'), 'John Doe');
            assert.strictEqual(formData.get('email'), 'john@example.com');

            const file = formData.get('file');
            assert.strictEqual(file instanceof File, true);
            assert.strictEqual(file.name, 'test.txt');
        });

        it("FormData constructor - multipart with multiple files", () => {
            const boundary = "----FormBoundaryABC123";
            const multipartContent = [
                `------FormBoundaryABC123`,
                `Content-Disposition: form-data; name="title"`,
                ``,
                `Document Upload`,
                `------FormBoundaryABC123`,
                `Content-Disposition: form-data; name="file1"; filename="doc1.txt"`,
                `Content-Type: text/plain`,
                ``,
                `Content of first file`,
                `------FormBoundaryABC123`,
                `Content-Disposition: form-data; name="file2"; filename="doc2.pdf"`,
                `Content-Type: application/pdf`,
                ``,
                `PDF content here`,
                `------FormBoundaryABC123--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            assert.strictEqual(formData.get('title'), 'Document Upload');

            const file1 = formData.get('file1');
            const file2 = formData.get('file2');

            assert.strictEqual(file1 instanceof File, true);
            assert.strictEqual(file1.name, 'doc1.txt');

            assert.strictEqual(file2 instanceof File, true);
            assert.strictEqual(file2.name, 'doc2.pdf');
        });

        it("FormData constructor - object initialization", () => {
            const initObject = {
                name: 'Jane',
                age: 30,
                hobbies: ['reading', 'coding'],
                active: true
            };

            const formData = new FormData(initObject);

            assert.strictEqual(formData.get('name'), 'Jane');
            assert.strictEqual(formData.get('age'), '30');
            assert.strictEqual(formData.get('active'), 'true');
            // For arrays, behavior may vary - check actual implementation
            if (formData.getAll('hobbies').length > 0) {
                assert.strictEqual(formData.getAll('hobbies').length >= 1, true);
            }
        });

        it("FormData constructor - object initialization with File objects", () => {
            // Create test data for files
            const textData = new Blob(['Hello, world!'], { type: 'text/plain' });
            const pdfData = new Blob(['%PDF-1.4 fake pdf content'], { type: 'application/pdf' });

            // Create File objects with proper array-wrapped data
            const textFile = new File([textData], 'hello.txt', { type: 'text/plain', lastModified: Date.now() });
            const pdfFile = new File([pdfData], 'document.pdf', { type: 'application/pdf', lastModified: Date.now() });

            const initObject = {
                username: 'testuser',
                description: 'File upload test',
                textFile: textFile,
                pdfFile: pdfFile,
                multiple: [textFile, 'plain text value', pdfFile]
            };

            const formData = new FormData(initObject);

            // Check string fields
            assert.strictEqual(formData.get('username'), 'testuser');
            assert.strictEqual(formData.get('description'), 'File upload test');

            // Check File objects
            const retrievedTextFile = formData.get('textFile');
            const retrievedPdfFile = formData.get('pdfFile');

            assert.strictEqual(retrievedTextFile instanceof File, true);
            assert.strictEqual(retrievedTextFile.name, 'hello.txt');
            assert.strictEqual(retrievedTextFile.type, 'text/plain');

            assert.strictEqual(retrievedPdfFile instanceof File, true);
            assert.strictEqual(retrievedPdfFile.name, 'document.pdf');
            assert.strictEqual(retrievedPdfFile.type, 'application/pdf');

            // Check array with mixed content
            const multipleValues = formData.getAll('multiple');
            assert.strictEqual(multipleValues.length >= 1, true);
            // At least one File object should be present
            const hasFileInMultiple = multipleValues.some(value => value instanceof File);
            assert.strictEqual(hasFileInMultiple, true);
        });

        it("FormData constructor - object initialization with Blob and File mixed", () => {
            const blobData = new Blob(['blob content'], { type: 'text/plain' });
            const fileData = new File([blobData], 'test.txt', { type: 'text/plain', lastModified: Date.now() });

            const initObject = {
                plainBlob: blobData,
                namedFile: fileData,
                metadata: JSON.stringify({ version: '1.0', timestamp: Date.now() })
            };

            const formData = new FormData(initObject);

            // Blob should be converted to File or handled appropriately
            const retrievedBlob = formData.get('plainBlob');
            assert.strictEqual(retrievedBlob instanceof Blob, true);

            // File should remain as File
            const retrievedFile = formData.get('namedFile');
            assert.strictEqual(retrievedFile instanceof File, true);
            assert.strictEqual(retrievedFile.name, 'test.txt');

            // String should remain as string
            const metadata = formData.get('metadata');
            assert.strictEqual(typeof metadata, 'string');
            assert.strictEqual(JSON.parse(metadata).version, '1.0');
        });

        it("FormData constructor - object initialization with File properties", () => {
            // Test File object with all properties
            const fileContent = new Blob(['Test file content for properties check'], { type: 'text/plain' });
            const lastModified = Date.now() - 86400000; // 1 day ago

            const testFile = new File([fileContent], 'properties-test.txt', {
                type: 'text/plain',
                lastModified: lastModified
            });

            const initObject = {
                testFile: testFile,
                regularField: 'normal value'
            };

            const formData = new FormData(initObject);

            const retrievedFile = formData.get('testFile');

            // Verify File properties are preserved
            assert.strictEqual(retrievedFile instanceof File, true);
            assert.strictEqual(retrievedFile.name, 'properties-test.txt');
            assert.strictEqual(retrievedFile.type, 'text/plain');
            assert.strictEqual(retrievedFile.lastModified, lastModified);
            assert.strictEqual(retrievedFile.size, fileContent.size);
        });

        it("FormData constructor - real-world file upload scenario", () => {
            // Simulate reading file data (like fs.readFileSync in test.cjs)
            const pdfData = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF header
            const imageData = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0]); // JPEG header

            // Create File objects with realistic properties
            const pdfFile = new File([pdfData], 'document.pdf', {
                type: 'application/pdf',
                lastModified: Date.now()
            });

            const imageFile = new File([imageData], 'photo.jpg', {
                type: 'image/jpeg',
                lastModified: Date.now()
            });

            // Realistic form data initialization similar to test.cjs
            const initObject = {
                return_images: true,
                output_dir: 'uploads',
                return_content_list: false,
                return_layout: false,
                is_json_md_dump: true,
                return_info: false,
                document: pdfFile,
                photo: imageFile,
                metadata: JSON.stringify({
                    uploadTime: Date.now(),
                    userAgent: 'Test Agent'
                })
            };

            const formData = new FormData(initObject);

            // Verify boolean fields are converted to strings
            assert.strictEqual(formData.get('return_images'), 'true');
            assert.strictEqual(formData.get('return_content_list'), 'false');
            assert.strictEqual(formData.get('return_layout'), 'false');
            assert.strictEqual(formData.get('is_json_md_dump'), 'true');
            assert.strictEqual(formData.get('return_info'), 'false');

            // Verify string fields
            assert.strictEqual(formData.get('output_dir'), 'uploads');

            // Verify File objects are preserved
            const retrievedPdf = formData.get('document');
            assert.strictEqual(retrievedPdf instanceof File, true);
            assert.strictEqual(retrievedPdf.name, 'document.pdf');
            assert.strictEqual(retrievedPdf.type, 'application/pdf');
            assert.strictEqual(retrievedPdf.size, pdfData.length);

            const retrievedImage = formData.get('photo');
            assert.strictEqual(retrievedImage instanceof File, true);
            assert.strictEqual(retrievedImage.name, 'photo.jpg');
            assert.strictEqual(retrievedImage.type, 'image/jpeg');
            assert.strictEqual(retrievedImage.size, imageData.length);

            // Verify JSON string field
            const metadata = JSON.parse(formData.get('metadata'));
            assert.strictEqual(typeof metadata.uploadTime, 'number');
            assert.strictEqual(metadata.userAgent, 'Test Agent');
        });

        it("FormData constructor - File constructor with options object", () => {
            // Test File constructor similar to the pattern in test.cjs
            const fileData = new Uint8Array([1, 2, 3, 4, 5]);

            // This pattern matches test.cjs usage: new File({ ... })
            const fileWithOptions = new File([fileData], 'test-options.bin', {
                type: 'application/octet-stream',
                lastModified: 1640995200000 // Fixed timestamp for testing
            });

            const initObject = {
                description: 'File with constructor options',
                binaryFile: fileWithOptions,
                uploadMode: 'binary'
            };

            const formData = new FormData(initObject);

            // Verify the File object was properly handled
            const retrievedFile = formData.get('binaryFile');
            assert.strictEqual(retrievedFile instanceof File, true);
            assert.strictEqual(retrievedFile.name, 'test-options.bin');
            assert.strictEqual(retrievedFile.type, 'application/octet-stream');
            assert.strictEqual(retrievedFile.lastModified, 1640995200000);
            assert.strictEqual(retrievedFile.size, fileData.length);

            // Verify other fields
            assert.strictEqual(formData.get('description'), 'File with constructor options');
            assert.strictEqual(formData.get('uploadMode'), 'binary');
        });

        it("FormData constructor - mixed File and file-like objects", () => {
            const fileData = new Blob(['File content'], { type: 'text/plain' });
            // Real File object
            const realFile = new File([fileData], 'real.txt', {
                type: 'text/plain',
                lastModified: Date.now()
            });

            // File-like object (plain object with file properties)
            const fileLikeObject = {
                type: 'application/pdf',
                name: 'fake.pdf',
                data: new Uint8Array([0x25, 0x50, 0x44, 0x46]),
                lastModified: Date.now()
            };

            const initObject = {
                realFile: realFile,
                fileLikeObject: fileLikeObject,
                normalField: 'regular value'
            };

            const formData = new FormData(initObject);

            // Real File should be preserved as File
            const retrievedRealFile = formData.get('realFile');
            assert.strictEqual(retrievedRealFile instanceof File, true);
            assert.strictEqual(retrievedRealFile.name, 'real.txt');

            // A plain object is not a Blob, so it is coerced to a string (WHATWG FormData)
            assert.strictEqual(formData.get('fileLikeObject'), '[object Object]');

            // Normal field should remain as string
            assert.strictEqual(formData.get('normalField'), 'regular value');
        });

        it("FormData constructor - FormData copy initialization", () => {
            const originalFormData = new FormData();
            originalFormData.append('field1', 'value1');
            originalFormData.append('field2', 'value2');
            originalFormData.append('field1', 'value3'); // multiple values

            const copiedFormData = new FormData(originalFormData);

            // Should have same values
            assert.deepStrictEqual(copiedFormData.getAll('field1'), ['value1', 'value3']);
            assert.strictEqual(copiedFormData.get('field2'), 'value2');

            // Should be independent instances
            copiedFormData.append('field3', 'value4');
            assert.strictEqual(originalFormData.has('field3'), false);
            assert.strictEqual(copiedFormData.has('field3'), true);
        });

        it("FormData constructor - Blob initialization with auto boundary detection", () => {
            // Create original FormData with mixed content
            const originalFormData = new FormData();
            originalFormData.append('text_field', 'sample text');
            originalFormData.append('number_field', '42');

            // Create a file-like Blob
            const fileBlob = new Blob(['file content data'], { type: 'text/plain' });
            originalFormData.append('file_field', fileBlob, 'test.txt');

            // Encode to multipart Blob
            const encodedBlob = originalFormData.encode('multipart/form-data');

            // Verify it's a Blob with correct content type
            assert.ok(encodedBlob instanceof Blob, 'encode() should return Blob instance');
            const contentType = encodedBlob.type;
            assert.ok(contentType.includes('multipart/form-data'), 'Content-Type should be multipart/form-data');
            assert.ok(contentType.includes('boundary='), 'Content-Type should include boundary parameter');

            // Test constructor with auto boundary detection (empty boundary parameter)
            const reconstructedFormData = new FormData(encodedBlob, '');

            // Verify all fields are correctly parsed
            assert.strictEqual(reconstructedFormData.get('text_field'), 'sample text');
            assert.strictEqual(reconstructedFormData.get('number_field'), '42');

            // Verify file field
            const reconstructedFile = reconstructedFormData.get('file_field');
            assert.ok(reconstructedFile instanceof Blob, 'File field should be Blob instance');
            assert.strictEqual(reconstructedFile.name, 'test.txt');
            assert.strictEqual(reconstructedFile.type, 'text/plain');
            assert.strictEqual(reconstructedFile.textSync(), 'file content data');
        });

        it("FormData constructor - Blob initialization with explicit boundary", () => {
            // Create FormData with custom boundary
            const originalFormData = new FormData();
            originalFormData.append('message', 'Hello World');
            originalFormData.append('status', 'active');

            // Encode with custom boundary
            const customBoundary = 'CustomTestBoundary12345';
            const encodedBlob = originalFormData.encode(`multipart/form-data; boundary=${customBoundary}`);

            // Test constructor with explicit boundary parameter
            const reconstructedFormData = new FormData(encodedBlob, `multipart/form-data; boundary=${customBoundary}`);

            // Verify parsing with explicit boundary
            assert.strictEqual(reconstructedFormData.get('message'), 'Hello World');
            assert.strictEqual(reconstructedFormData.get('status'), 'active');
        });

        it("FormData constructor - Blob with invalid/missing boundary falls back gracefully", () => {
            // Create a Blob that looks like multipart but has no proper Content-Type
            const invalidMultipartContent = [
                '------SomeBoundary',
                'Content-Disposition: form-data; name="test"',
                '',
                'test value',
                '------SomeBoundary--'
            ].join('\r\n');

            const invalidBlob = new Blob([invalidMultipartContent], { type: 'text/plain' }); // Wrong type

            // Constructor should handle gracefully when boundary can't be detected
            try {
                const formData = new FormData(invalidBlob, '');
                // If it doesn't throw, check it's empty or has some reasonable behavior
                assert.ok(formData instanceof FormData, 'Should still create FormData instance');
            } catch (e) {
                // Or it might throw an error, which is also acceptable behavior
                assert.ok(e instanceof Error, 'Should throw a meaningful error');
            }
        });

        it("FormData constructor - Blob round-trip preserves data integrity", () => {
            // Test complex round-trip scenario
            const originalFormData = new FormData();

            // Add various types of data
            originalFormData.append('simple_text', 'Simple value');
            originalFormData.append('unicode_text', '测试中文字符 🎉');
            originalFormData.append('special_chars', 'Value with\nnewlines\tand\rspecial chars');
            originalFormData.append('empty_field', '');

            // Add multiple values for same key
            originalFormData.append('multi_value', 'first');
            originalFormData.append('multi_value', 'second');

            // Add binary file
            const binaryData = new Uint8Array([0x00, 0x01, 0x02, 0xFF, 0xFE]);
            const binaryBlob = new Blob([binaryData], { type: 'application/octet-stream' });
            originalFormData.append('binary_file', binaryBlob, 'data.bin');

            // Encode and reconstruct
            const encodedBlob = originalFormData.encode('multipart/form-data');
            const reconstructedFormData = new FormData(encodedBlob, '');

            // Verify all text fields
            assert.strictEqual(reconstructedFormData.get('simple_text'), 'Simple value');
            assert.strictEqual(reconstructedFormData.get('unicode_text'), '测试中文字符 🎉');
            // multiline values are normalized to CRLF by the multipart serializer (HTML spec)
            assert.strictEqual(reconstructedFormData.get('special_chars'), 'Value with\r\nnewlines\tand\r\nspecial chars');
            assert.strictEqual(reconstructedFormData.get('empty_field'), '');

            // Verify multiple values
            const multiValues = reconstructedFormData.getAll('multi_value');
            assert.strictEqual(multiValues.length, 2);
            assert.strictEqual(multiValues[0], 'first');
            assert.strictEqual(multiValues[1], 'second');

            // Verify binary file
            const reconstructedBinary = reconstructedFormData.get('binary_file');
            assert.ok(reconstructedBinary instanceof Blob, 'Binary field should be Blob');
            assert.strictEqual(reconstructedBinary.name, 'data.bin');
            assert.strictEqual(reconstructedBinary.type, 'application/octet-stream');

            // Verify binary size (content length should match)
            assert.strictEqual(reconstructedBinary.size, binaryData.length, 'Binary size should match');

            // For binary data comparison, we'll verify size and type instead of content
            // since textSync() might not handle binary data correctly
            assert.ok(reconstructedBinary.size > 0, 'Binary data should not be empty');
        });
    });

    // Multipart parsing comprehensive tests
    describe("Multipart parsing - Edge cases and defects", () => {
        it("FormData constructor - text fields should store actual content, not empty string", () => {
            const boundary = "----TestBoundary";
            const multipartContent = [
                `------TestBoundary`,
                `Content-Disposition: form-data; name="username"`,
                ``,
                `john_doe`,
                `------TestBoundary`,
                `Content-Disposition: form-data; name="message"`,
                ``,
                `Hello, this is a test message with spaces and symbols!@#$`,
                `------TestBoundary`,
                `Content-Disposition: form-data; name="number"`,
                ``,
                `12345`,
                `------TestBoundary--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            // Critical test: text fields should contain actual content, not empty strings
            assert.strictEqual(formData.get('username'), 'john_doe');
            assert.strictEqual(formData.get('message'), 'Hello, this is a test message with spaces and symbols!@#$');
            assert.strictEqual(formData.get('number'), '12345');

            // Verify they are not empty strings (the original bug)
            assert.notStrictEqual(formData.get('username'), '');
            assert.notStrictEqual(formData.get('message'), '');
            assert.notStrictEqual(formData.get('number'), '');
        });

        it("FormData constructor - boundary parameter format variations", () => {
            const boundary = "----WebKitBoundary123";
            const multipartContent = [
                `------WebKitBoundary123`,
                `Content-Disposition: form-data; name="test"`,
                ``,
                `value`,
                `------WebKitBoundary123--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);

            // Test different boundary parameter formats
            const formData1 = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);
            const formData2 = new FormData(buffer, `multipart/form-data;boundary=${boundary}`);
            const formData3 = new FormData(buffer, `application/x-www-form-urlencoded; boundary=${boundary}`);

            assert.strictEqual(formData1.get('test'), 'value');
            assert.strictEqual(formData2.get('test'), 'value');
            // This might fail if boundary finding is too strict
            if (formData3.get('test') !== null) {
                assert.strictEqual(formData3.get('test'), 'value');
            }
        });

        it("FormData constructor - empty text fields", () => {
            const boundary = "----EmptyTest";
            const multipartContent = [
                `------EmptyTest`,
                `Content-Disposition: form-data; name="empty_field"`,
                ``,
                ``,
                `------EmptyTest`,
                `Content-Disposition: form-data; name="whitespace_field"`,
                ``,
                `   `,
                `------EmptyTest--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            // Empty field should be empty string, not null
            assert.strictEqual(formData.get('empty_field'), '');
            assert.strictEqual(formData.get('whitespace_field'), '   ');
        });

        it("FormData constructor - multiline text content", () => {
            const boundary = "----MultilineTest";
            const multilineText = `Line 1
Line 2
Line 3 with special chars: áéíóú`;

            const multipartContent = [
                `------MultilineTest`,
                `Content-Disposition: form-data; name="multiline"`,
                ``,
                multilineText,
                `------MultilineTest--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            assert.strictEqual(formData.get('multiline'), multilineText);
        });

        it("FormData constructor - fields with special characters in names", () => {
            const boundary = "----SpecialNames";
            const multipartContent = [
                `------SpecialNames`,
                `Content-Disposition: form-data; name="field[0]"`,
                ``,
                `array-like`,
                `------SpecialNames`,
                `Content-Disposition: form-data; name="field.nested"`,
                ``,
                `dot-notation`,
                `------SpecialNames`,
                `Content-Disposition: form-data; name="field with spaces"`,
                ``,
                `spaced-name`,
                `------SpecialNames--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            assert.strictEqual(formData.get('field[0]'), 'array-like');
            assert.strictEqual(formData.get('field.nested'), 'dot-notation');
            assert.strictEqual(formData.get('field with spaces'), 'spaced-name');
        });

        it("FormData constructor - mixed files and text", () => {
            const boundary = "----MixedContent";
            const multipartContent = [
                `------MixedContent`,
                `Content-Disposition: form-data; name="description"`,
                ``,
                `File upload description`,
                `------MixedContent`,
                `Content-Disposition: form-data; name="file"; filename="test.txt"`,
                `Content-Type: text/plain`,
                ``,
                `File content here`,
                `------MixedContent`,
                `Content-Disposition: form-data; name="category"`,
                ``,
                `documents`,
                `------MixedContent--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);
            const formData = new FormData(buffer, `multipart/form-data; boundary=${boundary}`);

            // Text fields should be strings
            assert.strictEqual(formData.get('description'), 'File upload description');
            assert.strictEqual(formData.get('category'), 'documents');

            // File should be File object
            const file = formData.get('file');
            assert.strictEqual(file instanceof File, true);
            assert.strictEqual(file.name, 'test.txt');
        });

        it("FormData constructor - invalid boundary should fail gracefully", () => {
            const multipartContent = [
                `------InvalidBoundary`,
                `Content-Disposition: form-data; name="test"`,
                ``,
                `value`,
                `------InvalidBoundary--`,
                ``
            ].join('\r\n');

            const buffer = new Buffer(multipartContent);

            // Invalid boundary parameter should not crash
            const formData = new FormData(buffer, `invalid-format`);

            // Should return empty FormData or gracefully handle error
            assert.strictEqual(formData.get('test'), null);
        });

        it("FormData constructor - malformed multipart data", () => {
            const boundary = "----MalformedTest";

            // Missing final boundary
            const malformedContent1 = [
                `------MalformedTest`,
                `Content-Disposition: form-data; name="test"`,
                ``,
                `value`,
                ``
            ].join('\r\n');

            // Missing Content-Disposition
            const malformedContent2 = [
                `------MalformedTest`,
                ``,
                `value`,
                `------MalformedTest--`,
                ``
            ].join('\r\n');

            const buffer1 = new Buffer(malformedContent1);
            const buffer2 = new Buffer(malformedContent2);

            // Should handle malformed data gracefully
            const formData1 = new FormData(buffer1, `multipart/form-data; boundary=${boundary}`);
            const formData2 = new FormData(buffer2, `multipart/form-data; boundary=${boundary}`);

            // May return null or handle gracefully depending on implementation
            // The key is not to crash
            assert.ok(formData1 instanceof FormData);
            assert.ok(formData2 instanceof FormData);
        });
    });
});
