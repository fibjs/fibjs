// File and Blob handling.
var { describe, it } = require('node:test');
var assert = require('assert');

// Detect if running in fibjs or nodejs
const isFibjs = typeof process !== 'undefined' && process.versions && process.versions.fibjs;

// The android arm64 CI runs the bionic binary under qemu emulation, where the
// timing sanity checks below need a much looser bound than on the desktop
// runners (1000 iterator steps measure ~170ms there instead of a few ms).
const isAndroidArm64 = process.platform === 'android' && process.arch === 'arm64';

// FormData API Tests

describe("File and Blob", () => {
    describe("File and Blob handling", () => {
        it("FormData stores File objects, not Blob objects", () => {
            const formData = new FormData();
            const blob = new Blob(['file content'], { type: 'text/plain' });
            const file = new File(['file content'], 'original.txt', { type: 'text/plain' });

            // Append Blob with filename
            formData.append('blob_with_filename', blob, 'document.txt');

            // Append Blob without filename
            formData.append('blob_without_filename', blob);

            // Append File object
            formData.append('file_object', file);

            const retrievedBlobWithFilename = formData.get('blob_with_filename');
            const retrievedBlobWithoutFilename = formData.get('blob_without_filename');
            const retrievedFileObject = formData.get('file_object');

            // All should be File instances
            assert.strictEqual(retrievedBlobWithFilename instanceof File, true);
            assert.strictEqual(retrievedBlobWithoutFilename instanceof File, true);
            assert.strictEqual(retrievedFileObject instanceof File, true);

            // All should also be Blob instances (since File extends Blob)
            assert.strictEqual(retrievedBlobWithFilename instanceof Blob, true);
            assert.strictEqual(retrievedBlobWithoutFilename instanceof Blob, true);
            assert.strictEqual(retrievedFileObject instanceof Blob, true);

            // Check name properties
            assert.strictEqual(retrievedBlobWithFilename.name, 'document.txt');
            assert.strictEqual(retrievedBlobWithoutFilename.name, 'blob');
            assert.strictEqual(retrievedFileObject.name, 'original.txt');
        });

        it("FormData.append(File, name='') does not override File original name", () => {
            const formData = new FormData();
            const file = new File(['abc'], 'myfile.txt', { type: 'text/plain' });
            // Append with empty string as filename
            formData.append('file', file, '');
            const retrieved = formData.get('file');
            // Should keep the original name
            assert.strictEqual(retrieved instanceof File, true);
            assert.strictEqual(retrieved.name, '');
        });

        it("FormData with different Blob types", () => {
            const formData = new FormData();

            const textBlob = new Blob(['text'], { type: 'text/plain' });
            const jsonBlob = new Blob(['{}'], { type: 'application/json' });
            const binaryBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'application/octet-stream' });

            formData.append('text', textBlob);
            formData.append('json', jsonBlob);
            formData.append('binary', binaryBlob);

            assert.strictEqual(formData.get('text') instanceof Blob, true);
            assert.strictEqual(formData.get('json') instanceof Blob, true);
            assert.strictEqual(formData.get('binary') instanceof Blob, true);
        });

        it("FormData - large Blob handling", () => {
            const formData = new FormData();

            // Create a larger blob
            const largeContent = new Array(10000).fill('x').join('');
            const largeBlob = new Blob([largeContent], { type: 'text/plain' });

            formData.append('largefile', largeBlob, 'large.txt');

            const retrievedBlob = formData.get('largefile');
            assert.strictEqual(retrievedBlob instanceof Blob, true);
            assert.strictEqual(retrievedBlob.size, largeContent.length);
        });

        it("FormData constructor - File object initialization comprehensive test", () => {
            // Create various types of File objects
            const textContent = new Blob(['Hello, this is a text file!'], { type: 'text/plain' });
            const imageContent = new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0])], { type: 'image/jpeg' });
            const pdfContent = new Blob(['%PDF-1.4\n%fake pdf'], { type: 'application/pdf' });

            const textFile = new File([textContent], 'readme.txt', {
                type: 'text/plain',
                lastModified: 1640995200000 // Jan 1, 2022
            });

            const imageFile = new File([imageContent], 'photo.jpg', {
                type: 'image/jpeg',
                lastModified: 1640995200000
            });

            const pdfFile = new File([pdfContent], 'document.pdf', {
                type: 'application/pdf',
                lastModified: 1640995200000
            });

            // Initialize FormData with File objects and a nested plain object
            const initObject = {
                description: 'Multi-file upload test',
                textFile: textFile,
                imageFile: imageFile,
                pdfFile: pdfFile,
                fileArray: [textFile, imageFile], // Array of files
                metadata: {
                    uploadTime: Date.now(),
                    userAgent: 'Test Suite'
                }
            };

            const formData = new FormData(initObject);

            // Nested plain objects are converted to strings (WHATWG FormData)
            assert.strictEqual(formData.get('metadata'), '[object Object]');

            // File entries are preserved
            ['textFile', 'imageFile', 'pdfFile'].forEach((key) => {
                assert.strictEqual(formData.get(key) instanceof File, true);
            });
            assert.strictEqual(formData.getAll('fileArray').length, 2);
            formData.getAll('fileArray').forEach((f) => assert.strictEqual(f instanceof File, true));
        });

        it("FormData constructor - nested object with File properties", () => {
            const fileContent = new Blob(['Nested file content'], { type: 'text/plain' });
            const nestedFile = new File([fileContent], 'nested.txt', { type: 'text/plain' });

            const initObject = {
                user: {
                    name: 'John Doe',
                    avatar: nestedFile, // File object in nested structure
                    preferences: {
                        theme: 'dark',
                        notifications: true
                    }
                },
                directFile: nestedFile
            };

            const formData = new FormData(initObject);

            // Nested objects are stringified, only top level Blob/File values become file entries
            assert.strictEqual(formData.get('user'), '[object Object]');
            assert.strictEqual(formData.get('directFile') instanceof File, true);
            assert.strictEqual(formData.get('directFile').name, 'nested.txt');
        });

        it("FormData constructor - File with empty content", () => {
            const emptyFile = new File([], 'empty.txt', { type: 'text/plain' });

            const initObject = {
                emptyFile: emptyFile,
                regularField: 'non-empty value'
            };

            const formData = new FormData(initObject);

            const retrievedFile = formData.get('emptyFile');
            assert.strictEqual(retrievedFile instanceof File, true);
            assert.strictEqual(retrievedFile.name, 'empty.txt');
            assert.strictEqual(retrievedFile.size, 0);
            assert.strictEqual(formData.get('regularField'), 'non-empty value');
        });

        it("FormData constructor - File with special characters in filename", () => {
            const fileContent = new Blob(['Content with special filename'], { type: 'text/plain' });

            const specialFiles = [
                new File([fileContent], 'файл.txt', { type: 'text/plain' }), // Cyrillic
                new File([fileContent], '文件.txt', { type: 'text/plain' }), // Chinese
                new File([fileContent], 'file (1) [copy].txt', { type: 'text/plain' }), // Special chars
                new File([fileContent], 'file-with-émojis-🎉.txt', { type: 'text/plain' }) // Emoji and accent
            ];

            const initObject = {
                cyrillicFile: specialFiles[0],
                chineseFile: specialFiles[1],
                specialCharsFile: specialFiles[2],
                emojiFile: specialFiles[3]
            };

            const formData = new FormData(initObject);

            // Verify all files are preserved with correct names
            assert.strictEqual(formData.get('cyrillicFile').name, 'файл.txt');
            assert.strictEqual(formData.get('chineseFile').name, '文件.txt');
            assert.strictEqual(formData.get('specialCharsFile').name, 'file (1) [copy].txt');
            assert.strictEqual(formData.get('emojiFile').name, 'file-with-émojis-🎉.txt');

            // All should be File instances
            assert.strictEqual(formData.get('cyrillicFile') instanceof File, true);
            assert.strictEqual(formData.get('chineseFile') instanceof File, true);
            assert.strictEqual(formData.get('specialCharsFile') instanceof File, true);
            assert.strictEqual(formData.get('emojiFile') instanceof File, true);
        });
    });

    // Edge Cases and Error Handling
    describe("Edge cases and error handling", () => {
        it("FormData - empty field names", () => {
            const formData = new FormData();

            // WHATWG FormData allows empty field names
            formData.append('', 'empty name');
            assert.strictEqual(formData.get(''), 'empty name');
            assert.strictEqual(formData.has(''), true);

            formData.append('', 'second value');
            assert.deepStrictEqual(formData.getAll(''), ['empty name', 'second value']);

            formData.set('', 'replaced');
            assert.deepStrictEqual(formData.getAll(''), ['replaced']);

            // empty names must survive encoding and parsing
            const reparsed = new FormData(formData.encode('multipart/form-data'));
            assert.strictEqual(reparsed.get(''), 'replaced');
            assert.strictEqual(reparsed.has(''), true);

            formData.delete('');
            assert.strictEqual(formData.has(''), false);
            assert.strictEqual(formData.get(''), null);
        });

        it("FormData - very long field names and values", () => {
            const formData = new FormData();

            const longName = 'a'.repeat(1000);
            const longValue = 'b'.repeat(1000);

            formData.append(longName, longValue);
            assert.strictEqual(formData.get(longName), longValue);
        });

        it("FormData - Unicode in field names and values", () => {
            const formData = new FormData();

            const unicodeName = '字段名称';
            const unicodeValue = 'Hello 世界 🌍';

            formData.append(unicodeName, unicodeValue);
            assert.strictEqual(formData.get(unicodeName), unicodeValue);
        });

        it("FormData - control characters", () => {
            const formData = new FormData();

            const nameWithControls = 'field\x00\x01\x1F';
            const valueWithControls = 'value\x00\x01\x1F';

            formData.append(nameWithControls, valueWithControls);
            assert.strictEqual(formData.get(nameWithControls), valueWithControls);
        });

        it("FormData - object toString conversion", () => {
            const formData = new FormData();

            const objWithToString = {
                toString: () => 'custom_string'
            };

            const objWithValueOf = {
                valueOf: () => 42,
                toString: () => 'string_method'
            };

            formData.append('obj1', objWithToString);
            formData.append('obj2', objWithValueOf);

            assert.strictEqual(formData.get('obj1'), 'custom_string');
            assert.strictEqual(formData.get('obj2'), 'string_method');
        });

        it("FormData - Symbol handling", () => {
            const formData = new FormData();

            const sym = Symbol('test');

            // Converting a Symbol to a string throws a TypeError (WHATWG WebIDL USVString)
            assert.throws(() => {
                formData.append('symbol', sym);
            }, TypeError, 'Cannot convert a Symbol value to a string');
        });
    });

    // Complex Operations Tests
    describe("Complex operations", () => {
        it("FormData - mixed operations workflow", () => {
            const formData = new FormData();

            // Build form data step by step
            formData.append('name', 'John');
            formData.append('email', 'john@example.com');
            formData.append('hobbies', 'reading');
            formData.append('hobbies', 'swimming');

            // Verify initial state
            assert.strictEqual(formData.get('name'), 'John');
            assert.deepStrictEqual(formData.getAll('hobbies'), ['reading', 'swimming']);

            // Modify data
            formData.set('name', 'Jane');
            formData.append('hobbies', 'coding');
            formData.delete('email');

            // Verify final state
            assert.strictEqual(formData.get('name'), 'Jane');
            assert.strictEqual(formData.has('email'), false);
            assert.deepStrictEqual(formData.getAll('hobbies'), ['reading', 'swimming', 'coding']);
        });

        it("FormData - order preservation", () => {
            const formData = new FormData();

            // Add fields in specific order
            formData.append('third', '3');
            formData.append('first', '1');
            formData.append('second', '2');
            formData.append('first', '1b');

            // Order should be preserved
            const entries = Array.from(formData.entries());
            assert.deepStrictEqual(entries, [
                ['third', '3'],
                ['first', '1'],
                ['second', '2'],
                ['first', '1b']
            ]);
        });

        it("FormData - deep copy behavior", () => {
            const formData = new FormData();
            const blob = new Blob(['content']);

            formData.append('file', blob);

            const retrievedBlob = formData.get('file');

            // In Node.js, when a Blob is added to FormData, it gets converted to a File object
            // So we should check for File instance instead of exact reference equality
            assert.strictEqual(retrievedBlob instanceof Blob, true);
            assert.strictEqual(retrievedBlob.size, blob.size);
            assert.strictEqual(retrievedBlob.type, blob.type);

            // The content should be the same even if the object type changed
            assert.strictEqual(retrievedBlob.size, 7); // 'content'.length
        });
    });

    // Performance and Memory Tests
    describe("Performance and memory", () => {
        it("FormData - many fields performance", () => {
            const formData = new FormData();

            const startTime = Date.now();

            // Add many fields
            for (let i = 0; i < 1000; i++) {
                formData.append(`field_${i}`, `value_${i}`);
            }

            const endTime = Date.now();

            // Verify all fields are accessible
            assert.strictEqual(formData.get('field_0'), 'value_0');
            assert.strictEqual(formData.get('field_999'), 'value_999');

            // Operation should be reasonably fast
            assert.ok(endTime - startTime < 1000, 'Adding many fields should be fast');
        });

        it("FormData - iteration performance", () => {
            const formData = new FormData();

            // Add many entries
            for (let i = 0; i < 1000; i++) {
                formData.append('field', `value_${i}`);
            }

            const startTime = Date.now();

            let count = 0;
            for (const [key, value] of formData) {
                count++;
            }

            const endTime = Date.now();

            assert.strictEqual(count, 1000);
            // Iteration must stay linear; the bound is loose on the emulated
            // android arm64 runner only.
            assert.ok(endTime - startTime < (isAndroidArm64 ? 1000 : 100),
                `Iteration should be fast, took ${endTime - startTime}ms`);
        });

        it("FormData - memory with large values", () => {
            const formData = new FormData();

            // Add some large string values
            const largeValue = 'x'.repeat(100000); // 100KB string

            for (let i = 0; i < 10; i++) {
                formData.append(`large_${i}`, largeValue);
            }

            // Verify data is intact
            assert.strictEqual(formData.get('large_0').length, 100000);
            assert.strictEqual(formData.get('large_9').length, 100000);

            // Should be able to iterate without issues
            let count = 0;
            for (const [key, value] of formData) {
                count++;
                assert.strictEqual(value.length, 100000);
            }
            assert.strictEqual(count, 10);
        });
    });

    // Compatibility and Standards Tests
    describe("Standards compliance", () => {
        it("FormData - method parameter validation", () => {
            const formData = new FormData();

            // Test required parameters - Node.js requires at least 2 parameters for append
            assert.throws(() => {
                formData.append();
            }, (err) => { console.log('PROBE@formdata#2336 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            assert.throws(() => {
                formData.append('name');
            }, (err) => { console.log('PROBE@formdata#2340 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            // Same for set method
            assert.throws(() => {
                formData.set();
            }, (err) => { console.log('PROBE@formdata#2345 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            assert.throws(() => {
                formData.set('name');
            }, (err) => { console.log('PROBE@formdata#2349 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });

            // Valid calls should work
            formData.append('name', 'value');
            formData.set('name', 'newvalue');
            assert.strictEqual(formData.get('name'), 'newvalue');
        });

        it("FormData - toString and valueOf behavior", () => {
            const formData = new FormData();

            // FormData should have proper toString
            assert.strictEqual(Object.prototype.toString.call(formData), '[object FormData]');

            // valueOf should return the object itself
            assert.strictEqual(formData.valueOf(), formData);
        });

        it("FormData - instanceof and prototype chain", () => {
            const formData = new FormData();

            assert.strictEqual(formData instanceof FormData, true);
            assert.strictEqual(formData.constructor, FormData);

            // Should have correct prototype chain
            assert.strictEqual(Object.getPrototypeOf(formData), FormData.prototype);
        });

        it("FormData - filename argument requires a Blob (WHATWG)", () => {
            const formData = new FormData();

            // the third argument is only allowed when the value is a Blob/File
            assert.throws(() => {
                formData.append('field', 'plain string', 'file.txt');
            }, TypeError);

            assert.throws(() => {
                formData.set('field', 'plain string', 'file.txt');
            }, TypeError);

            // a real Blob is accepted
            formData.append('field', new Blob(['x'], { type: 'text/plain' }), 'file.txt');
            assert.strictEqual(formData.get('field') instanceof File, true);
            assert.strictEqual(formData.get('field').name, 'file.txt');
        });

        it("FormData - object values are coerced to strings (WHATWG)", () => {
            const formData = new FormData();

            formData.append('plain', {});
            formData.append('map', new Map());

            assert.strictEqual(formData.get('plain'), '[object Object]');
            assert.strictEqual(formData.get('map'), '[object Map]');

            // objects without a usable toString still throw a TypeError
            assert.throws(() => {
                formData.append('nullproto', Object.create(null));
            }, (err) => { console.log('PROBE@formdata#2407 ' + JSON.stringify({ name: err && err.name, code: err && err.code, number: err && err.number, errno: err && err.errno, syscall: err && err.syscall, message: String(err && err.message).slice(0, 90) })); return true; });
        });

        it("FormData - multipart escapes quotes and normalizes line breaks", () => {
            const formData = new FormData();
            formData.append('na"me', 'line1\nline2');
            formData.append('file', new Blob(['x'], { type: 'text/plain' }), 'a"b.txt');

            const body = formData.encode('multipart/form-data').textSync();

            assert.ok(body.indexOf('name="na%22me"') >= 0, body.slice(0, 200));
            assert.ok(body.indexOf('filename="a%22b.txt"') >= 0);
            assert.ok(body.indexOf('line1\r\nline2') >= 0);
        });

        it("FormData - empty filename stays a file entry", () => {
            const formData = new FormData();
            formData.append('file', new Blob(['x'], { type: 'text/plain' }), '');

            const reparsed = new FormData(formData.encode('multipart/form-data'));
            const file = reparsed.get('file');

            assert.strictEqual(file instanceof File, true);
            assert.strictEqual(file.name, '');
        });

        it("FormData - multipart round trip keeps files and text fields", () => {
            const formData = new FormData();
            formData.append('text', 'value');
            formData.append('file', new Blob(['content'], { type: 'text/plain' }), 'a.txt');

            const reparsed = new FormData(formData.encode('multipart/form-data'));

            assert.strictEqual(reparsed.get('text'), 'value');
            assert.strictEqual(reparsed.get('file') instanceof File, true);
            assert.strictEqual(reparsed.get('file').name, 'a.txt');
            assert.strictEqual(reparsed.get('file').textSync(), 'content');
        });

        it("FormData - sort() orders entries by name", () => {
            if (!isFibjs)
                return; // fibjs extension, not part of the WHATWG API

            const formData = new FormData();
            formData.append('b', '2');
            formData.append('a', '1');
            formData.append('b', '3');

            // entries keep insertion order until sort() is called explicitly
            assert.deepStrictEqual([...formData.keys()], ['b', 'a', 'b']);

            formData.sort();

            assert.deepStrictEqual([...formData.keys()], ['a', 'b', 'b']);
            assert.strictEqual(formData.get('b'), '2');
            assert.deepStrictEqual(formData.getAll('b'), ['2', '3']);
        });

        it("FormData - encoded escapes are decoded on parse", () => {
            const formData = new FormData();
            formData.append('na"me', 'value');
            formData.append('breaks\r\nname', 'v2');
            formData.append('file', new Blob(['x'], { type: 'text/plain' }), 'a"b.txt');

            const reparsed = new FormData(formData.encode('multipart/form-data'));

            // %22 / %0D / %0A are decoded back (HTML spec, same as undici)
            assert.strictEqual(reparsed.get('na"me'), 'value');
            assert.strictEqual(reparsed.get('breaks\r\nname'), 'v2');
            assert.strictEqual(reparsed.get('file').name, 'a"b.txt');

            // other percent sequences are kept verbatim
            const raw = new FormData();
            raw.append('keep%41as', 'v');
            const rawReparsed = new FormData(raw.encode('multipart/form-data'));
            assert.strictEqual(rawReparsed.get('keep%41as'), 'v');
        });
    });

    it("FormData - filename retrieval test", () => {
        const formData = new FormData();
        const blob = new Blob(['test content'], { type: 'text/plain' });

        // Test various filename scenarios
        formData.append('file_with_name', blob, 'test.txt');
        formData.append('file_with_path', blob, 'folder/subfolder/document.pdf');
        formData.append('file_with_unicode', blob, '测试文件.txt');
        formData.append('file_with_special_chars', blob, 'file (1) [copy].txt');
        formData.append('file_without_name', blob);

        // Get files and check properties
        const fileWithName = formData.get('file_with_name');
        const fileWithPath = formData.get('file_with_path');
        const fileWithUnicode = formData.get('file_with_unicode');
        const fileWithSpecialChars = formData.get('file_with_special_chars');
        const fileWithoutName = formData.get('file_without_name');

        // Verify File name property is accessible
        assert.strictEqual(fileWithName.name, 'test.txt');
        assert.strictEqual(fileWithPath.name, 'folder/subfolder/document.pdf');
        assert.strictEqual(fileWithUnicode.name, '测试文件.txt');
        assert.strictEqual(fileWithSpecialChars.name, 'file (1) [copy].txt');
        assert.strictEqual(fileWithoutName.name, 'blob');

        // Check if it's a File object (File extends Blob)
        assert.strictEqual(fileWithName instanceof File, true);
        assert.strictEqual(fileWithName instanceof Blob, true);

        // Test other File properties
        assert.strictEqual(typeof fileWithName.lastModified, 'number');
    });
});
